// apps/api/src/regulations/scrapers/http-client.provider.ts
import axios, { AxiosInstance } from 'axios';

export const HTTP_CLIENT = 'HTTP_CLIENT';

export const httpClientProvider = {
  provide: HTTP_CLIENT,
  useFactory: (): AxiosInstance =>
    axios.create({
      timeout: 15000,
      headers: {
        'User-Agent': 'Regdar-Compliance-Bot/1.0 (compliance@regdar.io)',
      },
    }),
};
