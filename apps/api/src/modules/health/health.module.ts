import { Module } from "@nestjs/common";
import { HealthController } from "@/modules/health/health.controller";
import { StationController } from "@/modules/health/station.controller";

@Module({ controllers: [HealthController, StationController] })
export class HealthModule {}
