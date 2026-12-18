declare module 'praytime' {
  export type PrayTimeMethod =
    | 'MWL'
    | 'ISNA'
    | 'Egypt'
    | 'Makkah'
    | 'Karachi'
    | 'Tehran'
    | 'Jafari'
    | 'France'
    | 'Russia'
    | 'Singapore';

  export type PrayTimeAsrMethod = 'Standard' | 'Hanafi';
  export type PrayTimeMidnightMethod = 'Standard' | 'Jafari';
  export type PrayTimeHighLatsMethod =
    | 'None'
    | 'NightMiddle'
    | 'OneSeventh'
    | 'AngleBased';
  export type PrayTimeFormat = '24h' | '12h' | '12H' | 'x' | 'X';
  export type PrayTimeRounding = 'nearest' | 'up' | 'down' | 'none';

  export interface PrayTimeAdjustParams {
    fajr?: number;
    dhuhr?: string | number;
    asr?: PrayTimeAsrMethod | number;
    maghrib?: string | number;
    isha?: string | number;
    midnight?: PrayTimeMidnightMethod;
    highLats?: PrayTimeHighLatsMethod;
  }

  export interface PrayTimeResult {
    fajr: string;
    sunrise: string;
    dhuhr: string;
    asr: string;
    sunset: string;
    maghrib: string;
    isha: string;
    midnight: string;
  }

  export class PrayTime {
    methods: Record<string, Record<string, string | number>>;
    constructor(method?: PrayTimeMethod);
    method(method: PrayTimeMethod): this;
    adjust(params: PrayTimeAdjustParams): this;
    location(coordinates: [number, number]): this;
    timezone(timezone: string): this;
    utcOffset(utcOffset?: number | 'auto'): this;
    tune(offsets: Partial<Record<keyof PrayTimeResult, number>>): this;
    round(method?: PrayTimeRounding): this;
    format(format: PrayTimeFormat): this;
    times(date?: Date | [number, number, number] | number): PrayTimeResult;
    getTimes(
      date?: Date | [number, number, number] | number,
      location?: [number, number],
      timezone?: number | 'auto',
      dst?: number,
      format?: PrayTimeFormat,
    ): PrayTimeResult;
  }
}
