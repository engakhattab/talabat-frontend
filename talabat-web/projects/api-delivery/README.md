# api-delivery - GENERATED, DO NOT EDIT

`src/` is generated from the single `openapi/delivery-api.json` document (the Delivery Agent API,
`/api/agent/...`) by the custom `talabat-typescript-angular` generator, configured by
`openapi/delivery.config.json`. Any manual edit under `src/` will be overwritten.

From the `talabat-web` workspace root:

```bash
npm run api:generator:build
npm run api:gen:delivery
npm run api:verify
npx ng build api-delivery
```

Change the OpenAPI contract (in the backend) or the generator/template sources instead of generated
files. The guarded generation launcher cleans only this library's `src/` directory; it refuses any
other path, so regenerating this client never touches `api-customer`. `ng-package.json`, this
README and the library TypeScript configuration remain intact.

Enums are generated as string-literal unions (`stringEnums: false`), for example
`export type DeliveryAgentStatus = 'Offline' | 'Available' | 'Busy' | 'Suspended'`, so features
compare names, never numbers. Services live under `src/api/<operation-tag>/`; models under
`src/model/<domain>/`, with models used by several tags under `src/model/shared/`.
