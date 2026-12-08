"use client";

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import {
  DEFAULT_COMPANY_INFO,
  fetchCompanyInfoClient,
} from "@/lib/api/companyService";
import type { CompanyInfoResponse } from "@/lib/api/types";

interface CompanyInfoContextValue {
  company: CompanyInfoResponse;
  isRefreshing: boolean;
  refreshCompanyInfo: () => Promise<CompanyInfoResponse>;
}

const CompanyInfoContext = createContext<CompanyInfoContextValue | undefined>(
  undefined,
);

interface CompanyInfoProviderProps {
  initialCompany: CompanyInfoResponse;
  children: ReactNode;
}

export function CompanyInfoProvider({
  initialCompany,
  children,
}: CompanyInfoProviderProps) {
  const [company, setCompany] = useState<CompanyInfoResponse>(initialCompany);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const refreshCompanyInfo = useCallback(async () => {
    setIsRefreshing(true);
    try {
      const latest = await fetchCompanyInfoClient();
      setCompany(latest);
      return latest;
    } finally {
      setIsRefreshing(false);
    }
  }, []);

  const value = useMemo<CompanyInfoContextValue>(
    () => ({
      company,
      isRefreshing,
      refreshCompanyInfo,
    }),
    [company, isRefreshing, refreshCompanyInfo],
  );

  return (
    <CompanyInfoContext.Provider value={value}>
      {children}
    </CompanyInfoContext.Provider>
  );
}

export function useCompanyInfo(): CompanyInfoContextValue {
  const context = useContext(CompanyInfoContext);
  if (!context) {
    return {
      company: DEFAULT_COMPANY_INFO,
      isRefreshing: false,
      refreshCompanyInfo: fetchCompanyInfoClient,
    };
  }
  return context;
}
