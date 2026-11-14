# Design plan: Segmentrix Books

**Subject:** in-house billing for Segmentrix Solutions LLP, a Microsoft Dynamics / Business Central consultancy in Vadodara.
**Audience:** the owner, alone, several times a week, at a desk.
**Primary job:** raise a correct GST invoice in under a minute, and see at a glance who still owes money.

## Tokens
| Name | Hex | Role |
|---|---|---|
| Night | `#1B2550` | sidebar, document headings, the ink of the brand (from segmentrix.com header `#232E5C`, deepened) |
| Dynamics blue | `#104CBA` | the one action colour: primary buttons, links, focus ring (exact brand blue) |
| Desk | `#EEF1F6` | page background, cool grey, the surface the paper sits on |
| Paper | `#FFFFFF` | tables, forms, the invoice sheet |
| Rule | `#D9DFEA` | hairlines that group content |
| Graphite | `#56607C` | secondary text |
| Status: paid `#18794E` / partial `#104CBA` / unpaid `#9A5B00` / overdue `#B42318` | | text + 10% tint, never full-colour pills |

**Type:** Rubik only (the website's face, kept for continuity). 600 for headings, 400 body, tabular figures for every amount so columns of rupees line up. Scale 13 / 14 / 16 / 20 / 28.

**Layout:**
```
+---------+--------------------------------------------+
| Night   | Invoices                     [New invoice] |
| rail    | Outstanding ₹2,93,544 across 6 invoices    |
|         | [====collected====|==outstanding==|overdue]|
| logo    | tabs  · filters                            |
| nav     | table (hairline rows, amounts right)       |
+---------+--------------------------------------------+

Editor:
+----------------------+-------------------------------+
| form, one column     |  desk                         |
| client, dates, items |   +-----------------------+   |
| bank, notes          |   | live A4 invoice sheet |   |
| [Save invoice]       |   +-----------------------+   |
+----------------------+-------------------------------+
```
Left aligned throughout; numbers right aligned.

## Principles
1. **The paper is the hero.** One bold idea: while you type, the real invoice sheet updates beside the form, and that same sheet is what prints and what the client receives. No separate “preview” step.
2. **Money reads as a bar, not tiles.** Receivables are one sentence and one segmented bar (collected, outstanding, overdue), not four KPI cards.
3. **Quiet chrome.** No shadows on tables, no gradients, no all-caps eyebrows, no arrow glyphs on buttons. Hairlines group; whitespace separates.
4. **Words a bookkeeper uses:** "Record payment", "Payment recorded", "Balance due", "Place of supply".

## Review against the generic default
- First instinct was the Refrens look: purple header band on the item table and lavender boxes. Replaced with Night ink and hairlines so the invoice reads as Segmentrix, not as a template.
- First instinct for the dashboard was four stat cards. Replaced by the single collection bar, which also shows proportion.
- Cream background rejected for the cool Desk grey that matches the site's navy.
