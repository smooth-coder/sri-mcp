export interface SriCredentials {
  user: string;
  password: string;
}

export interface SearchPeriod {
  year: number;
  month: number;
  day?: number;
}

export interface DocumentRecord {
  rucEmisor: string;
  razonSocialEmisor: string;
  comprobante: string;
  serie: string;
  claveAcceso: string;
  fechaAutorizacion: string;
  fechaEmision: string;
  identificacionReceptor: string;
  valorSinImpuestos: number;
  iva: number;
  importeTotal: number;
  numeroDocumentoModificado: string;
}

export interface GetXmlResult {
  xml: string;
  filename: string;
}
