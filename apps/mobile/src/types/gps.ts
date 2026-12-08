export type GpsPoint = {
  lat: number;
  lng: number;
  timestamp: string;
  accuracy_m?: number;
  altitude_m?: number;
  speed_mps?: number;
  heading?: number;
  provider?: string;
};
