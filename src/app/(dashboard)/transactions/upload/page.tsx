"use client";

import { useState, useRef } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { useBranch } from "@/lib/branch-context";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { Upload, ImageIcon, CheckCircle, AlertTriangle, Trash2 } from "lucide-react";
import { toast } from "sonner";

type ExtractedRow = {
  date: string;
  type: "sale" | "expense";
  amount: number;
  notes: string | null;
  services: string[] | null;
  category: string | null;
  confidence: "high" | "medium" | "low";
};

export default function UploadPage() {
  const { currentBranch } = useBranch();
  const router = useRouter();
  const supabase = createClient();
  const fileRef = useRef<HTMLInputElement>(null);

  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [transcribing, setTranscribing] = useState(false);
  const [rows, setRows] = useState<ExtractedRow[] | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  function onFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setImageFile(file);
    setRows(null);
    setError("");
    const reader = new FileReader();
    reader.onload = () => setImagePreview(reader.result as string);
    reader.readAsDataURL(file);
  }

  async function transcribe() {
    if (!imageFile) return;
    setTranscribing(true);
    setError("");

    const reader = new FileReader();
    reader.onload = async () => {
      const dataUrl = reader.result as string;
      const [header, base64] = dataUrl.split(",");
      const mimeType = header.match(/:(.*?);/)?.[1] ?? "image/jpeg";

      try {
        const res = await fetch("/api/transcribe", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ imageBase64: base64, mimeType }),
        });
        const data = await res.json();
        if (data.error) throw new Error(data.error);
        setRows(data.items);
      } catch (err: unknown) {
        setError(err instanceof Error ? err.message : "Transcription failed");
      }
      setTranscribing(false);
    };
    reader.readAsDataURL(imageFile);
  }

  function updateRow(i: number, key: keyof ExtractedRow, value: string | number | string[] | null) {
    setRows((prev) => prev ? prev.map((r, idx) => idx === i ? { ...r, [key]: value } : r) : prev);
  }

  function deleteRow(i: number) {
    setRows((prev) => prev ? prev.filter((_, idx) => idx !== i) : prev);
  }

  async function save() {
    if (!rows || !currentBranch) return;
    setSaving(true);

    // Upload image to Supabase Storage
    let imageUrl: string | null = null;
    if (imageFile) {
      const ext = imageFile.name.split(".").pop();
      const path = `uploads/${currentBranch.id}/${Date.now()}.${ext}`;
      const { data: uploadData } = await supabase.storage.from("notebook-images").upload(path, imageFile);
      if (uploadData) {
        const { data: urlData } = supabase.storage.from("notebook-images").getPublicUrl(path);
        imageUrl = urlData.publicUrl;
      }
    }

    const inserts = rows.map((r) => ({
      branch_id: currentBranch.id,
      date: r.date,
      type: r.type,
      amount: r.amount,
      notes: r.notes,
      services: r.type === "sale" ? r.services : null,
      category: r.type === "expense" ? r.category : null,
      source: "image_upload",
      raw_image_url: imageUrl,
    }));

    const { error } = await supabase.from("transactions").insert(inserts);

    if (error) {
      toast.error("Failed to save: " + error.message);
    } else {
      toast.success(`${rows.length} transaction(s) saved`);
      router.push("/transactions");
    }
    setSaving(false);
  }

  const lowConfidenceCount = rows?.filter((r) => r.confidence === "low").length ?? 0;

  return (
    <div className="max-w-3xl space-y-4">
      <div>
        <h1 className="text-2xl font-bold">Upload Notebook Image</h1>
        <p className="text-sm text-muted-foreground">{currentBranch?.name}</p>
      </div>

      {/* Step 1: Upload */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Step 1 — Select Image</CardTitle>
          <CardDescription>Take a clear photo of your daily notebook summary</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <input ref={fileRef} type="file" accept="image/*" onChange={onFileChange} className="hidden" />
          <div
            onClick={() => fileRef.current?.click()}
            className="border-2 border-dashed rounded-lg p-8 text-center cursor-pointer hover:border-primary transition-colors"
          >
            {imagePreview ? (
              <img src={imagePreview} alt="Preview" className="max-h-64 mx-auto rounded object-contain" />
            ) : (
              <div className="space-y-2">
                <ImageIcon className="h-12 w-12 mx-auto text-muted-foreground" />
                <p className="text-sm text-muted-foreground">Click to select image</p>
              </div>
            )}
          </div>
          {imageFile && (
            <Button onClick={transcribe} disabled={transcribing} className="w-full">
              <Upload className="h-4 w-4 mr-2" />
              {transcribing ? "Reading image with AI…" : "Extract Transactions with AI"}
            </Button>
          )}
          {error && <Alert variant="destructive"><AlertDescription>{error}</AlertDescription></Alert>}
        </CardContent>
      </Card>

      {/* Step 2: Review */}
      {rows !== null && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Step 2 — Review & Edit</CardTitle>
            <CardDescription>
              {rows.length} transaction(s) found.
              {lowConfidenceCount > 0 && (
                <span className="text-yellow-600 ml-1">
                  ⚠️ {lowConfidenceCount} row(s) are low confidence — please review carefully.
                </span>
              )}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {rows.length === 0 && (
              <Alert>
                <AlertDescription>No transactions detected. Try a clearer photo.</AlertDescription>
              </Alert>
            )}

            {rows.map((row, i) => (
              <div
                key={i}
                className={`rounded-lg border p-3 space-y-2 ${row.confidence === "low" ? "border-yellow-400 bg-yellow-50" : "bg-white"}`}
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Badge variant={row.type === "sale" ? "default" : "destructive"}>{row.type}</Badge>
                    {row.confidence === "low" && (
                      <Badge variant="outline" className="text-yellow-700 border-yellow-400 text-xs">
                        <AlertTriangle className="h-3 w-3 mr-1" />
                        Low confidence
                      </Badge>
                    )}
                    {row.confidence === "high" && (
                      <CheckCircle className="h-4 w-4 text-green-500" />
                    )}
                  </div>
                  <button onClick={() => deleteRow(i)} className="text-muted-foreground hover:text-red-600">
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>

                <div className="grid grid-cols-3 gap-2">
                  <div className="space-y-1">
                    <label className="text-xs text-muted-foreground">Date</label>
                    <Input
                      type="date"
                      value={row.date}
                      onChange={(e) => updateRow(i, "date", e.target.value)}
                      className="text-sm h-8"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs text-muted-foreground">Amount (₱)</label>
                    <Input
                      type="number"
                      value={row.amount}
                      onChange={(e) => updateRow(i, "amount", parseFloat(e.target.value) || 0)}
                      className="text-sm h-8"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs text-muted-foreground">Type</label>
                    <Select value={row.type} onValueChange={(v) => updateRow(i, "type", v)}>
                      <SelectTrigger className="h-8 text-sm"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="sale">Sale</SelectItem>
                        <SelectItem value="expense">Expense</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="text-xs text-muted-foreground">
                    {row.type === "sale" ? "Services / Notes" : "Notes / Category"}
                  </label>
                  <Input
                    value={row.notes ?? ""}
                    onChange={(e) => updateRow(i, "notes", e.target.value)}
                    placeholder="Notes"
                    className="text-sm h-8"
                  />
                </div>
              </div>
            ))}

            {rows.length > 0 && (
              <Button onClick={save} disabled={saving} className="w-full">
                {saving ? "Saving…" : `Confirm & Save ${rows.length} Transaction(s)`}
              </Button>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
