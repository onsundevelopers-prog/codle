import type { CodleApi } from "../shared/types";

declare global {
  interface Window {
    codle: CodleApi;
  }
}

export {};
