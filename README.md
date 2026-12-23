# customer-data-mapping-agent

[![ci](https://github.com/gustavotinti/customer-data-mapping-agent/actions/workflows/ci.yml/badge.svg)](https://github.com/gustavotinti/customer-data-mapping-agent/actions/workflows/ci.yml) ![Node 24](https://img.shields.io/badge/node-24-5FA04E?logo=nodedotjs&logoColor=white) ![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white) ![License: MIT](https://img.shields.io/badge/license-MIT-blue)

Maps a customer's **messy CSV export** to a clean target schema. It proposes which column feeds each field, with a confidence and a reason, normalizes values, **quarantines bad rows with an explanation**, and **stops for human review** before anything is imported.

This is the first week of most integration and forward-deployed engagements: the customer sends an export from their CRM or spreadsheet, the headers are in Portuguese, dates are day-first, money is `R$ 1.299,90`, and a few rows are wrong. The job is to load what is good, explain what is not, and never guess silently.

**Stack:** TypeScript on Node 24 (native type stripping, zero runtime dependencies) · own RFC 4180 CSV parser with `;` detection · `node:test` · GitHub Actions.

## Demo

```bash
npm run demo     # node src/cli.ts data/acme-export.csv
```

```
mapping
  external_id  <- Cod Cliente      0.90  header "Cod Cliente" is a known alias
  full_name    <- Nome Completo    0.90  header "Nome Completo" is a known alias
  email        <- Contato Email    1.00  header "Contato Email" is a known alias; 86% of values look like email
  phone        <- Celular          1.00  header "Celular" is a known alias; 100% of values look like phone
  signup_date  <- Data Cadastro    1.00  header "Data Cadastro" is a known alias; 100% of values look like date
  mrr          <- Valor Mensal     1.00  header "Valor Mensal" is a known alias; 100% of values look like money
  plan         <- Plano            1.00  header "Plano" is a known alias; values are free/pro/business/enterprise

review needed     none
missing required  none
unused columns    Obs

rows 7  imported 2  quarantined 4  duplicates 1
  row 4: invalid email "carla(at)acme.com.br"
  row 5: invalid date "31/02/2024"
  row 6: "Gold" is not one of free, pro, business, enterprise
  row 8: external_id is required
  row 7: duplicate external_id C-002
```

Row numbers match the spreadsheet the customer has open, so the report can be sent back to them as is.

## How it works

1. **Plan.** `HeuristicProposer` scores each header against the field's aliases (Portuguese and English), then checks the sampled values against the field's type. When headers say nothing (`col1`, `info`), values decide, the confidence stays low, and the mapping goes to `needsReview`. A required field with no column stops the run.
2. **Approve.** On a real engagement this is where a person confirms the mapping with the customer. An LLM proposer can be added behind the same `MappingProposer` interface; it gets the same review gate.
3. **Apply.** Each value is normalized: names trimmed, emails lowercased and validated, phones to E.164, dates to ISO (day first, impossible dates rejected), money to integer cents in both `1.234,56` and `1,234.56` formats, enums checked.
4. **Report.** Good rows are imported, bad rows are quarantined with every reason, repeated ids are reported. Nothing is dropped silently.

## Layout

```
src/schema.ts     target schema: types, required fields, aliases
src/csv.ts        CSV parser (quotes, BOM, ; or , delimiter)
src/normalize.ts  money, dates, phones, emails, enums
src/mapper.ts     column mapping proposals with confidence and reasons
src/pipeline.ts   plan, apply, summary
src/cli.ts        dry run, optional --write to out/<name>.json
data/acme-export.csv  sample export with the usual problems
```

## Next steps

- LLM proposer for headers no alias list covers, measured against the heuristic on a set of real exports.
- Saved mappings per customer, so the second export of the month needs no review.
- Load step into Postgres or Firestore with upserts keyed by `external_id`.

## License

MIT
