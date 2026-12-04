# Tudor DTC case: research notes (2026-12-04)

Public facts (cite in the assumptions register), then working assumptions.

## Tudor business
- Rolex group sister brand; Tudor says it operates autonomously but shares Geneva export channels. Returned to US in 2013. Source: The Hour Markers, Jun 2024 (Morgan Stanley / LuxeConsult estimates). https://thehourmarkers.com/articles/tudor-sales-and-growth-plan
- Analyst revenue estimates disagree: ~CHF 625M (2023, THM 2024 article) vs CHF 360M (2024) / CHF 460M (2025) in the 2025 Swiss Watcher table as reported by THM. Units ~160-180k (2024-25 table) vs ~300k production (2024 article). Use a range and say so. https://www.thehourmarkers.com/articles/morgan-stanley-luxeconsult-ninth-annual-swiss-watcher-2025
- 1,700+ points of sale in 100 countries, 260+ Tudor boutiques (2024). Prices ~CHF 1,800 to 7,000+.
- US: tudorwatch.com "buy online" lists authorized retailers only; no Tudor-run US e-commerce. https://www.tudorwatch.com/en/buy/online/unitedstates
- Tudor debuted on Tmall Luxury (China) Feb 2026: digital DTC already tested elsewhere.
- Tudor Watch ID (since 2020): NFC chip in the guarantee card, read by phone, no registration. Natural hook for owner data capture. https://tudorwatch.com/tudor-care/tudor-watch-id
- 5-year warranty (since 2019/2020).

## Rolex group context
- Rolex bought Bucherer (incl. Tourneau Bucherer in US) in 2023: the group already owns the largest US multi-brand Tudor retailer. Key challenge question: is Bucherer "multi-brand wholesale" or the DTC channel?
- Rolex reported tech (Apps Run the World): SAP HCM (2012), SAP ECC 6.0 finance (2013), Dassault DELMIA Apriso MES (2017); new ERP Financial project 2022, live 2024 (vendor undisclosed); CRM, marketing automation, CDP, data warehouse entries with vendors undisclosed. https://www.appsruntheworld.com/customers-database/customers/view/rolex-switzerland
- Tudor's own stack is not public. Everything below about systems is an assumption.

## Peers / analogs
- Audemars Piguet: from 2018 moved to integrate retail within 3-5 years, now ~90% via own boutiques and AP Houses; rationale: keep retailer margin, control stock, own buyer data. https://uk.finance.yahoo.com/news/swiss-watchmaker-audemars-piguet-boost-revenue-taking-sales-133221147--finance.html
- Richemont: Salesforce Service Cloud, Marketing Cloud, Platform; 25+ data sources into a client "golden record"; boutique app on Salesforce Platform; myTrailhead for training. https://www.salesforce.com/de/customer-stories/richemont/
- The 1916 Company (large US AD): Salesforce Sales Cloud + Commerce Cloud, clienteling profile, 8 systems consolidated, 63% faster order close. https://www.salesforce.com/fr/customer-stories/the-1916-company/
- Rolex wholesale ~CHF 11.0B vs implied retail CHF 16.1B: retailer margin roughly 30%+.

## Market headwinds
- US tariff on Swiss goods 39% from Aug 2025, cut to 15% in Nov 2025 deal. Price increases in US. https://www.swissinfo.ch/eng/us-to-cut-tariffs-on-swiss-goods-to-15%25-in-breakthrough-deal/90335392

## Working stack assumptions (to label in the tool)
- ERP: SAP S/4HANA (group-level finance, orders, allocation, inventory). Medium confidence.
- Wholesale account management: Salesforce Sales Cloud (or SAP Sales Cloud). Low-medium.
- DTC: Salesforce Commerce Cloud + Service Cloud + Marketing Cloud (luxury peer pattern). Assumption.
- Clienteling: Salesforce-based advisor app. Assumption.
- Data: cloud data platform (Snowflake or Databricks). Assumption.
- HR/learning: SAP SuccessFactors (group used SAP HCM). Assumption.
- Owner data: Watch ID NFC guarantee card (real), after-sales service records.
