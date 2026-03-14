"use client";

import { createContext, useContext, useState, useEffect, ReactNode } from "react";
import { createClient } from "@/lib/supabase/client";

type Branch = { id: string; name: string; city: string | null };

type BranchContextType = {
  branches: Branch[];
  currentBranch: Branch | null;
  setCurrentBranch: (branch: Branch) => void;
  isOwner: boolean;
};

const BranchContext = createContext<BranchContextType>({
  branches: [],
  currentBranch: null,
  setCurrentBranch: () => {},
  isOwner: false,
});

export function BranchProvider({ children }: { children: ReactNode }) {
  const [branches, setBranches] = useState<Branch[]>([]);
  const [currentBranch, setCurrentBranchState] = useState<Branch | null>(null);
  const [isOwner, setIsOwner] = useState(false);
  const supabase = createClient();

  useEffect(() => {
    async function load() {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;

      const { data: userBranches } = await supabase
        .from("user_branches")
        .select("branch_id, is_owner, branches(id, name, city)")
        .eq("user_id", user.id);

      if (!userBranches) return;

      const ownerFlag = userBranches.some((ub) => ub.is_owner);
      setIsOwner(ownerFlag);

      const branchList = userBranches
        .map((ub) => ub.branches as unknown as Branch)
        .filter(Boolean);

      setBranches(branchList);

      const saved = localStorage.getItem("sotg_branch_id");
      const savedBranch = branchList.find((b) => b.id === saved);
      setCurrentBranchState(savedBranch ?? branchList[0] ?? null);
    }
    load();
  }, []);

  function setCurrentBranch(branch: Branch) {
    setCurrentBranchState(branch);
    localStorage.setItem("sotg_branch_id", branch.id);
  }

  return (
    <BranchContext.Provider value={{ branches, currentBranch, setCurrentBranch, isOwner }}>
      {children}
    </BranchContext.Provider>
  );
}

export const useBranch = () => useContext(BranchContext);
