export interface ScanDecision {
  status: string;
  key?: string;
  name?: string;
  open?: boolean;
  allowed?: boolean;
  remaining?: number | null;
  device?: string;
}
