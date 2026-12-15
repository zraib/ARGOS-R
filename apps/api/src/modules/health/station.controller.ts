import { readFile } from "node:fs/promises";
import { Controller, Get, Header, NotFoundException, StreamableFile } from "@nestjs/common";
import { ApiNotFoundResponse, ApiOkResponse, ApiOperation, ApiTags } from "@nestjs/swagger";
import { Public } from "@/common/decorators/public.decorator";

/** Un certificat, et RIEN d'autre : pas de clé privée glissée dans le même fichier. */
const CERTIFICATE_ONLY = /^\s*-----BEGIN CERTIFICATE-----[A-Za-z0-9+/=\s]+-----END CERTIFICATE-----\s*$/;

/** Le type auquel iOS, Android et Windows reconnaissent une autorité à installer. */
const CA_MIME = "application/x-x509-ca-cert";

/**
 * L'autorité HTTPS de la station (ADR 0031). Le certificat est public par
 * nature ; il se télécharge avant toute connexion, depuis le poste ou le
 * téléphone qui va l'installer. `STATION_CA_FILE` n'est renseignée que par
 * `deploy/compose.https.yml` : ailleurs la route répond 404.
 */
@ApiTags("health")
@Controller("station")
export class StationController {
  @Public()
  @Get("iris-autorite.crt")
  @Header("Content-Type", CA_MIME)
  @ApiOperation({ summary: "Certificat de l'autorité HTTPS de la station, à installer sur chaque poste (public)" })
  @ApiOkResponse({ description: "Certificat X.509 (PEM)", content: { [CA_MIME]: { schema: { type: "string", format: "binary" } } } })
  @ApiNotFoundResponse({ description: "La station n'a pas d'autorité propre (HTTP, ou certificat public)" })
  async authority(): Promise<StreamableFile> {
    const file = process.env.STATION_CA_FILE;
    const pem = file ? await readFile(file, "utf8").catch(() => "") : "";
    if (!CERTIFICATE_ONLY.test(pem)) throw new NotFoundException("Cette station n'a pas d'autorité de certification propre.");
    return new StreamableFile(Buffer.from(pem, "utf8"), { type: CA_MIME });
  }
}
