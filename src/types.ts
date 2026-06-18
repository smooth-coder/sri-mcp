export interface SriCredentials {
  ruc: string;
  username: string;
  password: string;
}

export interface SearchPeriod {
  year: number;
  month: number;
  day?: number;
  dateFrom: string;
  dateTo: string;
}

export interface InvoiceRecord {
  claveAcceso: string;
  comprobante: string;
  serie: string;
  fechaAutorizacion: string;
  fechaEmision: string;
  valorSinImpuestos: number;
  iva: number;
  importeTotal: number;
}

export interface GetXmlResult {
  xml: string;
  filename: string;
}
