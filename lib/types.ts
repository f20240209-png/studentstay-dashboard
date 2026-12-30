export type CampusId =
  | "rmit-city"
  | "unimelb-parkville"
  | "monash-caulfield"
  | "monash-clayton"
  | "swinburne-hawthorn"
  | "deakin-burwood"
  | "latrobe-bundoora"
  | "vu-footscray";

export type CampusInfo = {
  id: CampusId;
  name: string;
  shortName: string;
  suburb: string;
  defaultSuburbs: string[];
};

export const MELBOURNE_CAMPUSES: CampusInfo[] = [
  {
    id: "rmit-city",
    name: "RMIT University (City Campus)",
    shortName: "RMIT City",
    suburb: "Melbourne CBD",
    defaultSuburbs: ["Southbank", "Melbourne CBD", "Carlton", "North Melbourne"],
  },
  {
    id: "unimelb-parkville",
    name: "University of Melbourne (Parkville)",
    shortName: "UniMelb Parkville",
    suburb: "Parkville",
    defaultSuburbs: ["Carlton", "Parkville", "North Melbourne", "Melbourne CBD", "Southbank"],
  },
  {
    id: "monash-caulfield",
    name: "Monash University (Caulfield)",
    shortName: "Monash Caulfield",
    suburb: "Caulfield East",
    defaultSuburbs: ["Caulfield", "Malvern East", "Southbank", "Melbourne CBD"],
  },
  {
    id: "monash-clayton",
    name: "Monash University (Clayton)",
    shortName: "Monash Clayton",
    suburb: "Clayton",
    defaultSuburbs: ["Clayton", "Caulfield", "Oakleigh", "Malvern East"],
  },
  {
    id: "swinburne-hawthorn",
    name: "Swinburne University (Hawthorn)",
    shortName: "Swinburne Hawthorn",
    suburb: "Hawthorn",
    defaultSuburbs: ["Hawthorn", "Richmond", "Melbourne CBD", "Southbank"],
  },
  {
    id: "deakin-burwood",
    name: "Deakin University (Burwood)",
    shortName: "Deakin Burwood",
    suburb: "Burwood",
    defaultSuburbs: ["Burwood", "Box Hill", "Hawthorn", "Clayton"],
  },
  {
    id: "latrobe-bundoora",
    name: "La Trobe University (City / Bundoora)",
    shortName: "La Trobe",
    suburb: "Melbourne CBD / Bundoora",
    defaultSuburbs: ["Melbourne CBD", "Carlton", "Brunswick", "Fitzroy"],
  },
  {
    id: "vu-footscray",
    name: "Victoria University (City Tower / Footscray)",
    shortName: "Victoria Uni",
    suburb: "Melbourne CBD / Footscray",
    defaultSuburbs: ["Melbourne CBD", "Southbank", "North Melbourne", "Docklands"],
  },
];

export type PortalSource =
  | "Stay with KA"
  | "realestate.com.au"
  | "Domain"
  | "Flatmates.com.au"
  | "Scape Living"
  | "UniLodge"
  | "Iglu Melbourne"
  | "Amberstudent";

export type RoomType =
  | "Private bedroom"
  | "Studio"
  | "Shared bedroom"
  | "Entire apartment / flat";
export type TriToggle = "TRUE" | "FALSE" | "UNKNOWN";

export type PreferenceWeights = {
  budget: number;
  location: number;
  bills: number;
  roomAndBath: number;
  lease: number;
};

export type StudentGender =
  | "Male"
  | "Female"
  | "Non-binary"
  | "Prefer not to say";

export type UserProfile = {
  name: string;
  gender: StudentGender;
  age: number | null;
  email: string;
  personalPhone: string;
  aiAgentPhone: string;
  onboarded: boolean;
  locationGuideSeen?: boolean;
};

export type SearchPreferences = {
  searchMode: "solo" | "group";
  groupSize: number;
  searchScope: "selected-suburbs" | "all-melbourne";
  campus: CampusId;
  preferredSuburbs: string[];
  maxWeeklyBudget: number;
  preferredMoveIn: string;
  latestMoveIn: string;
  minLeaseWeeks: number;
  maxLeaseWeeks: number;
  roomType: RoomType | "Any";
  privateBathroom: "Required" | "Preferred" | "Any";
  furnished: boolean;
  billsIncluded: "Required" | "Preferred" | "Any";
  weights: PreferenceWeights;
};

export type EnquiryStage =
  | "RECOMMENDED"
  | "ENQUIRED"
  | "CALL_IN_PROGRESS"
  | "REPORT_READY"
  | "SHORTLISTED"
  | "CANCELLED_BY_AI";

export type TranscriptTurn = {
  speaker: "AI_AGENT" | "AGENCY";
  speakerName: string;
  text: string;
  timestamp: string;
};

export type PropertyReport = {
  headline: string;
  executiveSummary: string;
  verifiedWeeklyTotal: number | null;
  verifiedFacts: { label: string; value: string; verifiedByCall: boolean }[];
  pros: string[];
  watchouts: string[];
  recommendation:
    | "STRONG_SHORTLIST"
    | "WORTH_CONSIDERING"
    | "CAUTION"
    | "DECLINE_RECOMMENDED";
  callDirection:
    | "INBOUND_CALLBACK"
    | "OUTBOUND_ENQUIRY"
    | "OUTBOUND_CANCELLATION";
  callDurationSec: number;
  completedAt: string;
  transcriptTurns: TranscriptTurn[];
};

export type HiddenCallReveal = {
  actualBillsIncluded: boolean;
  extraWeeklyBillsIfExcluded: number;
  negotiatedOrCorrectedWeeklyRent?: number;
  priceConflictNote?: string;
  pressureDepositRedFlag?: boolean;
  earliestFlexibleMoveIn?: string;
  minLeaseAcceptedWeeks?: number;
  agentPersonalityNote: string;
};

export type CatalogListing = {
  id: string;
  title: string;
  suburb: string;
  postcode: string;
  address: string;
  sourcePortal: PortalSource;
  listingUrl: string;
  imageUrl?: string;
  galleryUrls?: string[];
  isLiveListing?: boolean;
  rawDescription?: string;
  isFeaturedPartner: boolean;
  sponsorBadge?: string;
  agencyName: string;
  agentContactName: string;
  agencyPhone: string;
  referenceCode: string;
  quotedRent: number;
  quotedPeriod: "WEEK" | "CALENDAR_MONTH";
  weeklyRent: number;
  bond: number;
  availableFrom: string;
  minLeaseWeeks: number;
  maxLeaseWeeks: number;
  roomType: RoomType;
  bedrooms?: number;
  bathrooms?: number;
  maxOccupants?: number;
  isEntireProperty?: boolean;
  privateBathroom: TriToggle;
  furnished: TriToggle;
  billsIncluded: TriToggle;
  estimatedBillsWeekly: number;
  amenities: string[];
  campusTransitMinutes: Record<CampusId, number>;
  transitSummary: string;
  unknownFieldsBeforeCall: string[];
  hiddenCallReveal: HiddenCallReveal;
  lastSeenAt?: string;
  lastVerifiedAt?: string;
  listingStatus?: "ACTIVE" | "STALE" | "LEASED" | "ARCHIVED";
};

export type PropertyRuntimeState = {
  propertyId: string;
  stage: EnquiryStage;
  enquiredAt?: string;
  shortlistedAt?: string;
  cancelledAt?: string;
  cancellationNote?: string;
  customQuestionsAsked?: string[];
  verifiedWeeklyRent?: number;
  verifiedBillsIncluded?: TriToggle;
  verifiedTotalWeeklyCost?: number | null;
  priceConflictNote?: string;
  scamOrPressureFlag?: boolean;
  report?: PropertyReport;
};

export type ScoreBreakdown = {
  budget: number;
  location: number;
  bills: number;
  roomAndBath: number;
  lease: number;
};

export type TrueLivingCostBreakdown = {
  rentWeekly: number;
  utilitiesWeekly: number;
  utilitiesNote: string;
  transportWeekly: number;
  transportNote: string;
  trueWeeklyTotal: number;
  allInclusiveAdvantage: boolean;
};

export type ScoredProperty = CatalogListing & {
  stage: EnquiryStage;
  bedroomsCount: number;
  bathroomsCount: number;
  occupantsSupported: number;
  entireProperty: boolean;
  effectiveWeeklyRent: number;
  totalWeeklyCost: number | null;
  perPersonWeeklyCost: number | null;
  trueLivingCost: TrueLivingCostBreakdown;
  effectiveBillsIncluded: TriToggle;
  commuteMinutes: number;
  passesHardFilters: boolean;
  filterNotes: string[];
  whyItFitsYou: string[];
  vicTenancyAlerts: string[];
  scoreBreakdown: ScoreBreakdown;
  matchScore: number;
  starRating: number;
  priorityRank: number;
  priorityLabel: string;
  report?: PropertyReport;
  cancellationNote?: string;
  enquiredAt?: string;
  shortlistedAt?: string;
  cancelledAt?: string;
};

export type AgentChatMessage = {
  id: string;
  role: "user" | "assistant";
  text: string;
  createdAt: string;
  executedActions?: string[];
  referencedPropertyIds?: string[];
};

export type ActivityEvent = {
  id: string;
  timestamp: string;
  type:
    | "ONBOARDING"
    | "WEIGHTS_UPDATED"
    | "AUTO_ENQUIRY"
    | "VOICE_CALL_COMPLETED"
    | "SHORTLISTED"
    | "AI_CANCELLATION_CALL";
  title: string;
  details: string;
  propertyId?: string;
};

export type WorkspaceState = {
  workspaceId: string;
  updatedAt: string;
  totalCatalogSize: number;
  profile: UserProfile;
  preferences: SearchPreferences;
  propertyStates: Record<string, PropertyRuntimeState>;
  customListings: CatalogListing[];
  chatHistory: AgentChatMessage[];
  activityLog: ActivityEvent[];
};

export type SuburbRecommendation = {
  suburb: string;
  postcode: string;
  tagline: string;
  fitScore: number;
  commuteMinutes: number;
  commuteMode: string;
  typicalWeeklyRentSolo: string;
  typicalWeeklyRentGroupPerPerson: string;
  budgetFitLabel: "Great Budget Fit" | "Within Stretch" | "Premium Area";
  matchingListingsCount: number;
  whyGoodForYou: string[];
  nearbyHighlights: { category: "Campus" | "Groceries" | "Lifestyle" | "Transit"; text: string }[];
};

export type WorkspaceSnapshot = {
  workspaceId: string;
  updatedAt: string;
  totalCatalogSize: number;
  filteredCount: number;
  profile: UserProfile;
  preferences: SearchPreferences;
  suburbRecommendations: SuburbRecommendation[];
  topMatches: ScoredProperty[];
  matchingListings: ScoredProperty[];
  allActiveEnquiries: ScoredProperty[];
  chatHistory: AgentChatMessage[];
  activityLog: ActivityEvent[];
  llmMode: "gemini-helium" | "built-in-engine";
  databaseMode?: "supabase-postgres" | "local-fallback";
  listingsSource?: "supabase-postgres" | "static-fallback";
  listingsSyncedAt?: string;
};
