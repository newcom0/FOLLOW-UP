// What stands in for axios in the demo build (next.config.ts): its backend is in the browser, so no call ever leaves for
// a server, and the 56 KB that would make one stay out of every page. Should one be made after all, it fails and says so.
const refuse = () => Promise.reject(new Error("The demo build has no server: this call has no demo backend (mock.ts)."));
const never = { use: () => 0 };

const client = {
  interceptors: { request: never, response: never },
  request: refuse,
  get: refuse,
  delete: refuse,
  head: refuse,
  post: refuse,
  put: refuse,
  patch: refuse,
};

const noServer = { create: () => client };
export default noServer;
export class AxiosError extends Error {}
