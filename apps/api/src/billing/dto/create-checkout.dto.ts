import { IsNotEmpty, IsIn, IsString } from 'class-validator';

export class CreateCheckoutDto {
  @IsNotEmpty()
  @IsIn(['starter', 'growth', 'pro'])
  plan: 'starter' | 'growth' | 'pro';

  @IsNotEmpty()
  @IsString()
  returnUrl: string;
}
