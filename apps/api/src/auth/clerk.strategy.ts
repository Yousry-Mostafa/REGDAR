import { Injectable } from '@nestjs/common';
import { verifyToken } from '@clerk/backend';

@Injectable()
export class ClerkStrategy {
  async validateToken(token: string): Promise<any> {
    return verifyToken(token, {
      secretKey: process.env.CLERK_SECRET_KEY,
    });
  }
}
