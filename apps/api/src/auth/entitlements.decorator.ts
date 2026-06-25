import { SetMetadata } from '@nestjs/common';

export const Entitlements = (...features: string[]) =>
  SetMetadata('entitlements', features);
