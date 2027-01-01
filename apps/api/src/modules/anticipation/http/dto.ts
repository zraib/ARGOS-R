import { ApiProperty } from "@nestjs/swagger";
import { IsString, MaxLength, MinLength } from "class-validator";

export class RegionQuery {
  @ApiProperty({ description: "Nom exact de la région (« Souss-Massa »)", maxLength: 60 })
  @IsString()
  @MinLength(1)
  @MaxLength(60)
  region!: string;
}
