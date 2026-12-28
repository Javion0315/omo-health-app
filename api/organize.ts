// Retired. Even vocabulary indices can reveal private observations.
export default {
  async fetch(_req: Request) {
    return new Response(null, {
      status: 410,
      headers: { "Cache-Control": "private, no-store" },
    });
  },
};
