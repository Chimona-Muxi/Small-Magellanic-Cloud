// Only signed envelopes reach the fixed Apps Script endpoint. No mailbox credentials.
export async function relayRequest(body, request = fetch) {
  const {id, data, mac} = body || {};
  if (typeof id !== "string" || !/^AKfy[\w-]{30,180}$/.test(id) ||
      typeof data !== "string" || data.length > 4096 ||
      typeof mac !== "string" || !/^[a-f0-9]{64}$/.test(mac)) throw Error("Invalid request");
  const signal = AbortSignal.timeout(28000);
  const r = await request("https://script.google.com/macros/s/" + id + "/exec", {
    method:"POST", body:JSON.stringify({data,mac}), redirect:"manual", signal
  });
  const u = new URL(r.headers.get("location"));
  if (![302,303].includes(r.status) || u.origin !== "https://script.googleusercontent.com" ||
      u.pathname !== "/macros/echo" || u.username || u.password) throw Error("Invalid deployment");
  const response = await request(u, {redirect:"error",signal});
  if (!response.ok || !response.headers.get("content-type")?.includes("application/json")) throw Error("Invalid result");
  let text = "";
  const decoder = new TextDecoder();
  for await (const bytes of response.body) {
    text += decoder.decode(bytes,{stream:true});
    if (text.length > 32000) throw Error("Too large");
  }
  return JSON.parse(text + decoder.decode());
}
