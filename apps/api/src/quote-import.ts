/**
 * Importar presupuestos desde un archivo (formato `tgs-smart-quotes/presupuestos@1`, ver @tgs/contracts).
 * Se valida el archivo entero antes de crear nada; después cada presupuesto se crea con la misma lógica que
 * "Crear presupuesto" (QuotesController.create): numeración, totales, versión 1 en borrador y auditoría.
 */
import { BadRequestException, Body, Controller, Post } from "@nestjs/common";
import { quoteCreateSchema, quoteImportSchema, quoteImportToCreateInputs, type QuoteImportInput } from "@tgs/contracts";
import { CurrentUser, jsonSafe, ZodPipe, type RequestUser } from "./infrastructure.js";
import { QuotesController } from "./quotes.js";

@Controller("quotes")
export class QuoteImportController {
  private readonly quotes = new QuotesController();

  @Post("import")
  async import(@Body(new ZodPipe(quoteImportSchema)) body: QuoteImportInput, @CurrentUser() actor: RequestUser) {
    // Primero se valida todo, para no dejar el archivo creado a medias por un error en el último presupuesto.
    const inputs = quoteImportToCreateInputs(body).map((input, i) => {
      const parsed = quoteCreateSchema.safeParse(input);
      if (!parsed.success) {
        const issue = parsed.error.issues[0];
        throw new BadRequestException(`Presupuesto ${i + 1} («${input.internalName}»): ${issue?.path.join(".")} ${issue?.message}`);
      }
      return parsed.data;
    });
    const created: Array<{ id: string; visibleNumber: string; internalName: string; totalSaleCents: string | null }> = [];
    for (const input of inputs) {
      const family = (await this.quotes.create(input, actor)) as {
        id: string;
        visibleNumber: string;
        internalName: string;
        versions?: Array<{ totalSaleCents: bigint | string }>;
        version?: { totalSaleCents: bigint | string };
      };
      const total = family.versions?.[0]?.totalSaleCents ?? family.version?.totalSaleCents ?? null;
      created.push({ id: family.id, visibleNumber: family.visibleNumber, internalName: family.internalName, totalSaleCents: total == null ? null : String(total) });
    }
    return jsonSafe({ created });
  }
}
