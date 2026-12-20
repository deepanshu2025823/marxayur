import { redirect } from "next/navigation";

/** Old address of the booking lookup, still used in earlier emails. */
export default async function StatusPage({ searchParams }: PageProps<"/booking-status">) {
  const { ref } = await searchParams;
  redirect(typeof ref === "string" ? `/account/?ref=${encodeURIComponent(ref)}` : "/account/");
}
