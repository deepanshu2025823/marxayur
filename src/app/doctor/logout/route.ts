import { redirectTo } from "@/lib/http";
import { destroySession } from "@/lib/auth";

export async function POST(req: Request) {
  await destroySession();
  return redirectTo(req, "/doctor/login/");
}
