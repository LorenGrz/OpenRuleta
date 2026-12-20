/**
 * True when the request declares a JSON body. Write routes refuse anything
 * else before reading the body: a cross-site <form> can send text/plain or
 * urlencoded bodies without a CORS preflight.
 */
export function isJson(request: Request): boolean {
  return (
    request.headers.get("content-type")?.startsWith("application/json") ?? false
  );
}
