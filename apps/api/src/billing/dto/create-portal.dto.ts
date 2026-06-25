import { IsNotEmpty, IsString } from 'class-validator';

export class CreatePortalDto {
  @IsNotEmpty()
  @IsString()
  returnUrl: string;
}
