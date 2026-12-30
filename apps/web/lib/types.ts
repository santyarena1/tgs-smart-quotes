export type AuthUser = {
  id: string;
  username: string;
  displayName: string | null;
  role: "ADMIN" | "VENDEDOR";
  branchId: string | null;
  /** El local del usuario está en modo rápido: sin temas animados ni efectos y sin LITE. */
  fastMode?: boolean;
};

export type Product = {
  id: string;
  name: string;
  costCents: string;
  salePriceCents: string;
  markupBps: number;
  /** IVA del producto en bps (1050 = 10,5 %). Null = sin cargar. */
  ivaBps?: number | null;
  usesGeneralMarkup: boolean;
  defaultLineId: string | null;
  active: boolean;
  lastUsedAt?: string | null;
  createdAt?: string;
  updatedAt?: string;
  defaultLine?: PcLine | null;
};

export type ProductQuoteUsage = {
  familyId: string;
  visibleNumber: string;
  internalName: string;
  customerName: string | null;
  version: number;
  state: string;
  quantity: number;
  usedAt: string;
};

export type ComboItem = {
  id?: string;
  productId: string;
  quantity: number;
  position: number;
  product?: Pick<
    Product,
    "id" | "name" | "active" | "costCents" | "salePriceCents" | "markupBps" | "defaultLineId"
  > | null;
};

export type Combo = {
  id: string;
  name: string;
  description: string | null;
  active: boolean;
  sortOrder: number;
  items: ComboItem[];
};

export type Customer = {
  id: string;
  name: string;
  phone: string | null;
  dni: string | null;
  address?: string | null;
  taxCondition?: string | null;
  /** EMPRESA lleva razón social (name), CUIT y condición frente al IVA. */
  kind?: "PERSONA" | "EMPRESA";
  cuit?: string | null;
  email?: string | null;
  contactName?: string | null;
};

export type PcLine = {
  id: string;
  name: string;
  sortOrder: number;
  active: boolean;
  aliases: string[];
  keyLine: boolean;
  concept: "CPU" | "MOTHERBOARD" | "GPU" | "OTHER";
};

export type CompanySettings = {
  id: "singleton";
  logoUrl: string | null;
  faviconUrl: string | null;
  name: string;
  taxCondition: string;
  cuit: string;
  grossIncome: string;
  activityStart: string;
  address: string;
  phones: string;
  footerText: string;
  rmaUrl: string;
  primaryColor: string;
  accentColor: string;
  listInterestBps: number;
  chequeInterestBps?: number;
  ivaBps?: number;
  updatedAt?: string;
};

export type Branding = {
  name: string;
  logoUrl: string | null;
  faviconUrl: string | null;
  primaryColor: string;
  accentColor: string;
};

export type PdfSettings = {
  id: "singleton";
  template: "CLASICO" | "MODERNO";
  financingBbvaNote: string | null;
  validityDays: number | null;
  showListPrice: boolean;
  showCashTransfer: boolean;
  showFinancing: boolean;
  showBbva: boolean;
  showOtherBanks: boolean;
  showFinancingNote: boolean;
  showTaxData: boolean;
  showServicesBlock: boolean;
  showWindows: boolean;
  showDrivers: boolean;
  showDelay: boolean;
  showRma: boolean;
  showExtraObservation: boolean;
  showIndividualPrices: boolean;
  showComponentDetail: boolean;
  builtPcTitle: string;
  builtPcDescription: string;
  assemblyText: string;
  installText: string;
  windowsText: string;
  driversText: string;
  estimatedDelay: string;
  rmaText: string;
  lineOrder: string[];
  updatedAt?: string;
};

export type PdfLayoutBlockKey =
  | "logo" | "companyName" | "companyTaxData" | "quoteTitle" | "quoteMeta"
  | "quoteData" | "companyFiscalData" | "servicesBlock" | "itemsTable"
  | "itemsTable.colCode" | "itemsTable.colName" | "itemsTable.colQty"
  | "itemsTable.colAmount" | "totalsBlock" | "financingBlock"
  | "observation" | "rmaBlock" | "footerText";
export type PdfLayoutStyle = {
  x?: number; y?: number; width?: number; height?: number; fontSize?: number;
  color?: string; fontFamily?: string; fontWeight?: number;
  hidden?: boolean;
  textAlign?: "left" | "center" | "right" | "justify";
  italic?: boolean; uppercase?: boolean; lineHeight?: number;
  background?: string; borderColor?: string; borderWidth?: number;
  borderRadius?: number; padding?: number;
};
export type PdfLabelKey =
  | "quoteTitle" | "quoteDataTitle" | "fiscalDataTitle"
  | "colCode" | "colName" | "colQty" | "colAmount"
  | "listPriceLabel" | "cashPriceLabel" | "observationLabel";
export type PdfLayoutDocument = {
  /** Rótulos de plantilla reescritos desde el editor. */
  labels?: Partial<Record<PdfLabelKey, string>>;
  accentColor?: string; textColor?: string; fontFamily?: string;
  theme?: "halloween" | "navidad";
  tableHeaderBg?: string; tableHeaderColor?: string; tableBorderColor?: string;
  tableZebra?: boolean; tableDensity?: "compact" | "normal" | "comfortable";
  cardRadius?: number; cardBackground?: string; cardBorderColor?: string;
};
export type PdfFlowSection = "header" | "cards" | "services" | "items" | "totals" | "observation" | "rma" | "footer" | "end";
export type PdfCustomBlock = {
  id: string; text: string; x: number; y: number; width: number;
  fontSize?: number; color?: string; fontFamily?: string; fontWeight?: number;
  align?: "left" | "center" | "right"; hidden?: boolean;
  /** Capa en el flujo: antes de esa sección ("end" = al final). Sin valor: libre en x/y. */
  before?: PdfFlowSection;
};
export type PdfLayoutConfig = {
  version: 1;
  blocks: Partial<Record<PdfLayoutBlockKey, PdfLayoutStyle>>;
  document?: PdfLayoutDocument;
  customBlocks?: PdfCustomBlock[];
};
export type PdfLayoutSettings = {
  id: "singleton";
  layout: PdfLayoutConfig;
  updatedAt?: string;
};

export type AiSettings = {
  id: "singleton";
  enabled: boolean;
  model: string;
  apiKeyMasked: string | null;
  hasKey: boolean;
  analysisEnabled: boolean;
  similarityEnabled: boolean;
  compatibilityEnabled: boolean;
  responsesEnabled: boolean;
  ambiguousSimilarityAi: boolean;
  monthlyBudgetUsdCents: string | null;
  generalMarkupBps: number;
  productSimilarityThreshold: number;
  frequentSupportThreshold: number;
  pcDescriptionPrompt?: string | null;
  productDescriptionPrompt?: string | null;
  gamesToAnalyze?: string | null;
  updatedAt?: string;
};

export type ChatbotMode = "OFF" | "SUGGEST" | "AUTO";
export type ChatbotQuoteRef = {familyId: string; version: number | null; useLatest: boolean};
export type ChatbotResponseEntry = {
  id: string;
  enabled: boolean;
  activators: string[];
  similarityThreshold: number;
  answer: string;
  context: string;
  attachments: {
    imageUrl: string | null;
    url: string | null;
    quote: ChatbotQuoteRef | null;
  };
};
export type ChatbotAdCampaign = {
  id: string;
  enabled: boolean;
  adId: string;
  name: string;
  headline: string;
  context: string;
  openingMessage: string;
  advertisedPriceCents: string | null;
  quote: ChatbotQuoteRef | null;
  seen?: boolean;
};
export type ChatbotSettings = {
  id: "singleton";
  enabled: boolean;
  defaultMode: ChatbotMode;
  model: string | null;
  persona: string;
  openingMessages: string[];
  closingMessages: string[];
  responses: ChatbotResponseEntry[];
  escalationKeywords: string[];
  escalationInstructions: string;
  modelCanEscalate: boolean;
  businessHours: {
    enabled: boolean;
    timezone: string;
    schedule: Record<
      "monday" | "tuesday" | "wednesday" | "thursday" | "friday" | "saturday" | "sunday",
      Array<{ from: string; to: string }>
    >;
  };
  outsideHoursBehavior: { mode: "OFF" | "STALL" | "NORMAL"; message: string };
  responseStyle: {
    length: "SHORT" | "MEDIUM" | "DETAILED";
    maxCharacters: number;
    emoji: "NONE" | "SPARING" | "NATURAL";
    paragraphs: "COMPACT" | "SHORT" | "FREE";
    avoidRepetition: boolean;
  };
  productMessageIntro: string;
  quoteSendPrompt: string;
  multiMessage: {
    enabled: boolean;
    splitMode: "AI_NATURAL" | "AI_PLUS_FIXED" | "FIXED_ONLY";
    maxBubbles: number;
    openingMessage: string;
    closingMessage: string;
    quoteFollowup: {enabled:boolean;message:string};
    draftMode: "QUEUE" | "JOINED" | "FIRST_ONLY";
    betweenDelayMinSeconds: number;
    betweenDelayMaxSeconds: number;
  };
  ignoredAutoMessages: string[];
  autoDelayMaxSeconds: number;
  reuseSimilarityThreshold: number;
  recontactEnabled: boolean;
  recontactDays: number;
  recontactPrompt: string;
  recontactMaxAttempts: number;
  scanIntervalSeconds: number;
  maxRecentSnippets: number;
  summaryRefreshEvery: number;
  sendConfirmationTimeoutMs: number;
  replyDebounceSeconds?: number;
  autoResumeHours?: number;
  transcribeAudio?: boolean;
  describeImages?: boolean;
  salesRules: string[];
  stagePlaybook: Record<string, string>;
  writingFilters: { noAccents: boolean; noOpeningMarks: boolean; noFinalPeriod: boolean; noFormatting: boolean };
  bannedWords: string[];
  styleExamples: string[];
  teamAlerts: { enabled: boolean; numbers: string[]; templateId: string | null; autoSendQuote: boolean };
  ads: ChatbotAdCampaign[];
  requestKeywords: string[];
  updatedAt?: string;
};

export type RecontactCandidate = {
  chatKey: string;
  displayName: string | null;
  lastOutboundAt: string;
  recontactCount: number;
  daysSince: number;
};

export type RecontactHistoryItem = {
  chatKey: string;
  displayName: string | null;
  recontactCount: number;
  lastRecontactAt: string;
  lastRecontactText: string | null;
  repliedAfter: boolean;
};

export type FinancingPlan = {
  id: string;
  installments: number;
  interestBps: number;
  bank: string | null;
  description: string | null;
  active: boolean;
  sortOrder: number;
};

export type CalculatorGroupKind = "CASH" | "LIST" | "PLAN";

export type CalculatorPlan = {
  id: string;
  installments: number;
  interestBps: number;
  sortOrder: number;
  visible: boolean;
};

export type CalculatorGroup = {
  id: string;
  key: string;
  label: string;
  iconUrl: string | null;
  iconUrls?: string[];
  kind: CalculatorGroupKind;
  sortOrder: number;
  visible: boolean;
  note: string | null;
  plans: CalculatorPlan[];
};

export type QuoteItem = {
  id?: string;
  productId: string | null;
  name: string;
  lineId: string | null;
  quantity: number;
  costCents: string;
  markupBps: number;
  salePriceCents?: string;
  frozenCostCents?: string;
  frozenMarkupBps?: number;
  frozenSalePriceCents?: string;
  frozenName?: string;
  /** IVA incluido en el precio, en bps. */
  ivaBps?: number | null;
  subtotalCents?: string;
  position: number;
  observation?: string | null;
};

export type QuoteState =
  | "BORRADOR"
  | "ENVIADO"
  | "ACEPTADO"
  | "RECHAZADO"
  | "REEMPLAZADO"
  | "NO_CONCRETADO";

export type QuoteVersion = {
  id: string;
  version: number;
  state: QuoteState;
  totalCostCents: string;
  totalSaleCents: string;
  profitCents: string;
  effectiveMarkupBps: number;
  publicObservation: string | null;
  tradeIns?: { showValues: boolean; items: Array<{ name: string; valueCents: string }> } | null;
  /** Presupuesto Web: producto de la tienda de cada componente, WiFi ofrecido y total del presupuesto común. Null = presupuesto común. */
  webMeta?: import("@tgs/contracts").QuoteWebMeta | null;
  /** Ajustes del PDF de esta versión (p. ej. `offerWifi: "MOSTRAR"` = nota de placa WiFi). */
  pdfOverrides?: Record<string, "HEREDAR" | "MOSTRAR" | "OCULTAR"> | null;
  /** Presupuesto Web: vence a los 2 días de crearse o de la última revisión. */
  expiresAt?: string | null;
  checkedAt?: string | null;
  alertsJson?: Array<{ type: "OUT_OF_STOCK" | "PRICE_CHANGED" | "NOT_FOUND"; itemName: string; message: string; at: string }> | null;
  items: QuoteItem[];
  sentAt?: string | null;
  reason?: string | null;
  createdAt?: string;
  creator?: Pick<AuthUser, "id" | "username" | "displayName">;
  pdfs?: QuotePdfRow[];
};

export type QuotePdfRow = {
  id: string;
  kind: "SIMPLE" | "DETALLADO" | "FORMAL";
  versionId?: string;
  versionNumber?: number;
  versionState?: QuoteState;
  sizeBytes?: number;
  createdAt: string;
  isActiveVersion?: boolean;
  sha256?: string;
};

export type Quote = {
  id: string;
  visibleNumber: string;
  internalName: string;
  requestId: string | null;
  customerId: string | null;
  isBuiltPc: boolean;
  /** Imagen de referencia de cómo quedaría la PC (generada con IA); el PDF la muestra si está. */
  referenceImageUrl?: string | null;
  referenceImageKey?: string | null;
  /** 'COMBO' = pack de productos que se publica en la tienda como un producto único (BLOCK-10). */
  kind?: "PC" | "COMBO";
  /** Combos: descuento inverso en puntos básicos (1000 = 10 %). */
  comboDiscountBps?: number;
  /** Combos: visible en la tienda y en la búsqueda. */
  storeVisible?: boolean;
  activeVersion: number;
  autoRepublish?: boolean;
  thumbnailUrl?: string | null;
  /** Título y bajada con los que se publica en la tienda (independientes del nombre interno). */
  webTitle?: string | null;
  webTagline?: string | null;
  customer?: Customer | null;
  request?: QuoteRequest | null;
  branch?: { id: string; name: string } | null;
  version?: QuoteVersion | null;
  activeQuoteVersion?: QuoteVersion | null;
  versions?: QuoteVersion[];
  items?: QuoteItem[];
  collections?: Array<{
    collectionId: string;
    familyId?: string;
    collection?: Collection;
  }>;
};

export type CollectionQuoteSummary = {
  id: string;
  visibleNumber: string;
  internalName: string;
  customerName?: string | null;
};

export type Collection = {
  id: string;
  name: string;
  /** Local donde se creó; null = sin local (se ve en todos). */
  branchId?: string | null;
  description: string | null;
  sortOrder: number;
  icon: string | null;
  archived: boolean;
  favorite: boolean;
  visibleInExtension: boolean;
  /** Protegida (por defecto): editar un presupuesto de la colección crea otro en vez de modificarlo. */
  isProtected?: boolean;
  familyIds?: string[];
  quotes?: CollectionQuoteSummary[];
};

export type RequestState =
  | "PENDIENTE"
  | "EN_PREPARACION"
  | "LISTA"
  | "ENVIADA"
  | "CERRADA";

export type QuoteRequest = {
  id: string;
  title: string;
  originalText: string;
  internalNotes: string;
  customerId: string | null;
  detectedPhone: string | null;
  maximumBudgetCents: string | null;
  expectedUse: string | null;
  requiredComponents: string[];
  assigneeId: string | null;
  state: RequestState;
  customer?: Customer | null;
};

export type NavId =
  | "dashboard"
  | "presupuestos"
  | "productos"
  | "catalogo-acustock"
  | "combos"
  | "clientes"
  | "lineas"
  | "solicitudes"
  | "colecciones"
  | "calculadora"
  | "notificaciones"
  | "recontactos"
  | "editor-pdf"
  | "usuarios"
  | "empleados"
  | "gastos"
  | "publicacion-web"
  | "fichas-componentes"
  | "mi-cuenta"
  | "modulo-externo"
  | "configuracion";

export type ExternalModuleSettings = {
  id: string;
  enabled: boolean;
  updatedAt: string;
};

/** Semilla para abrir el editor de presupuesto desde una solicitud. */
export type QuoteFromRequestSeed = {
  requestId: string;
  customerId: string | null;
  internalName: string;
};

export type TimelineEvent = {
  id: string;
  type: string;
  createdAt: string;
  metadata?: unknown;
  previous?: unknown;
  next?: unknown;
  versionNumber?: number | null;
  description?: string;
  descriptions?: string[];
  creator?: Pick<AuthUser, "id" | "username" | "displayName"> | null;
};

export type DashboardSummary = {
  countsByState: Record<string, number>;
  averageTicket: {
    ACEPTADO: string | null;
    RECHAZADO: string | null;
    NO_CONCRETADO: string | null;
  };
  averageTimes?: {
    requestToReadyMs: number | null;
    sendToAcceptMs: number | null;
  };
  unresolved: number;
};

export function getActiveVersion(quote: Quote): QuoteVersion | null {
  return (
    quote.version ??
    quote.activeQuoteVersion ??
    quote.versions?.find((v) => v.version === quote.activeVersion) ??
    quote.versions?.[0] ??
    null
  );
}

export function getQuoteItems(quote: Quote): QuoteItem[] {
  const version = getActiveVersion(quote);
  if (version?.items?.length) {
    return version.items.map((item, index) => ({
      productId: item.productId ?? null,
      name: item.frozenName ?? item.name,
      lineId: item.lineId ?? null,
      quantity: item.quantity,
      costCents: item.frozenCostCents ?? item.costCents,
      markupBps: item.frozenMarkupBps ?? item.markupBps,
      salePriceCents: item.frozenSalePriceCents ?? item.salePriceCents,
      position: item.position ?? index,
      observation: item.observation ?? null,
      ivaBps: item.ivaBps ?? null,
      subtotalCents: item.subtotalCents,
    }));
  }
  return quote.items ?? [];
}
