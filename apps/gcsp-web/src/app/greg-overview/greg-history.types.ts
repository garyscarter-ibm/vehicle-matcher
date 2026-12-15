export interface GregRelease { readonly releaseId: string; readonly date: string; readonly live: boolean;
  readonly released: number; readonly buddy: number; readonly manual: number; readonly notTaken: number }
export interface GregHistoryOffers { readonly made: number; readonly accepted: number; readonly declined: number; readonly expired: number; readonly averageHoursToAnswer: number }
export interface GregDeclineReason { readonly key: string; readonly label: string; readonly count: number }
export interface GregDemandSupply { readonly key: string; readonly label: string; readonly wanted: number; readonly released: number }
export interface GregOrderMix { readonly label: string; readonly fuel: string; readonly cars: number }
export interface GregLastOrder { readonly label: string; readonly cars: number; readonly confirmedOn: string; readonly placed: number }
export interface GregNextOrder { readonly releaseLabel: string; readonly cars: number; readonly employeesCovered: number; readonly renewBy: string;
  readonly spendGbp: number; readonly noImmediateTaker: number; readonly mix: readonly GregOrderMix[]; readonly reasons: readonly string[]; readonly lastOrder: GregLastOrder }
export interface GregHistory { readonly runId: string; readonly asOf: string; readonly releases: readonly GregRelease[]; readonly offers: GregHistoryOffers;
  readonly declineReasons: readonly GregDeclineReason[]; readonly demandVsSupply: readonly GregDemandSupply[]; readonly nextOrder: GregNextOrder }
