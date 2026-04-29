// netlify/edge-functions/proxy.js

// Resolve the backend address from Netlify settings.
// BACKEND_URL is the deployment-time key; the sample URL is only a placeholder.
const SERVICE_ORIGIN = Netlify.env.get("BACKEND_URL") || "https://your-backend-server.com";

export default async function routeThroughEdge(clientRequest, edgeContext) {
  try {
    const clientLocation = new URL(clientRequest.url);
    // Pass the incoming path and query through without rewriting them.
    const requestRoute = clientLocation.pathname + clientLocation.search;
    const backendLocation = new URL(requestRoute, SERVICE_ORIGIN).toString();

    // Clone the browser/client headers before sending them to the origin server.
    const originHeaders = new Headers(clientRequest.headers);
    originHeaders.delete("host");
    originHeaders.delete("x-forwarded-proto");
    originHeaders.delete("x-forwarded-host");

    // Create the outbound request and keep the body as a direct stream.
    const originRequest = new Request(backendLocation, {
      method: clientRequest.method,
      headers: originHeaders,
      body: clientRequest.body,   // Streamed body, no manual buffering.
      redirect: "manual",
    });

    // Relay the request to the configured backend service.
    const originReply = await fetch(originRequest);

    // Copy response headers while skipping connection-level headers.
    const clientHeaders = new Headers();
    for (const [headerKey, headerContent] of originReply.headers.entries()) {
      if (!["transfer-encoding", "connection", "keep-alive"].includes(headerKey.toLowerCase())) {
        clientHeaders.set(headerKey, headerContent);
      }
    }

    // Send the backend response back to the visitor as a streamed response.
    return new Response(originReply.body, {
      status: originReply.status,
      statusText: originReply.statusText,
      headers: clientHeaders,
    });
  } catch (caughtError) {
    console.error("Proxy error:", caughtError);
    return new Response(`Proxy Error: ${caughtError.message}`, { status: 502 });
  }
}
