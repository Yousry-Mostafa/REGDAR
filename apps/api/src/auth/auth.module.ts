import { Module } from '@nestjs/common';
import { ClerkStrategy } from './clerk.strategy';
import { AuthGuard } from './auth.guard';

@Module({
  providers: [ClerkStrategy, AuthGuard],
  exports: [ClerkStrategy, AuthGuard],
})
export class AuthModule {}
