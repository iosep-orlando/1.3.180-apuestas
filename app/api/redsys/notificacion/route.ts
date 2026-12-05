import { confirmPayment } from "@/lib/store/bets";
import { redsysConfig, verifyResponse } from "@/lib/redsys";

// La notificación de REDSYS, servidor a servidor (POST de formulario). Es
// la confirmación fiable: no depende de que el usuario vuelva a la web. No
// llega a localhost (REDSYS no lo ve): ahí confirma la página de retorno.
//
// Cualquiera puede hacer un POST aquí: sin una firma válida no se confirma nada.
export async function POST(request: Request) {
  const form = await request.formData().catch(() => null);
  const params = String(form?.get("Ds_MerchantParameters") ?? "");
  const signature = String(form?.get("Ds_Signature") ?? "");
  const result = verifyResponse(redsysConfig().key, params, signature);
  if (!result) return new Response("Firma no válida", { status: 400 });
  try {
    await confirmPayment(result, "notificacion");
  } catch (error) {
    console.error("Notificación de REDSYS", error);
    return new Response("Error", { status: 500 });
  }
  return new Response("OK");
}
