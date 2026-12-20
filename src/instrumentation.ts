/** Every five minutes: frees slots whose online payment was abandoned (or confirms them if Stripe says they were paid). */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs" || process.env.NODE_ENV !== "production") return;
  const run = async () => {
    try {
      const [{ expireHolds }, { notifyPaid }, { syncBookingToGoogle }] = await Promise.all([import("./lib/orders"), import("./lib/notify"), import("./lib/gcal")]);
      for (const id of await expireHolds()) {
        await syncBookingToGoogle(id);
        await notifyPaid(id);
      }
    } catch (e) {
      console.error("release unpaid bookings", e);
    }
  };
  setInterval(run, 5 * 60_000).unref?.();
}
