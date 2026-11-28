# Mise: 2-minute live demo

Verdict: one shop owner, one morning. The judges join the group buy from their own phones and push the price down live, and the demo ends on the Savings screen with Ali about £80 to £90 better off this week. Keys in order: R, Refresh, wings quantity, G, Join, judges scan the QR (P is the backup), S, N, S.

Presenter: one person, live on stage, laptop on the projector, no slides. Product first.

## Before you go on stage (do all of it, every time)

1. `.env` in the repo root holds `PARALLEL_API_KEY`. Never open that file on the projector.
2. Stop any Mise server or Vite dev server you were running. Then, from the repo root in PowerShell, run `.\demo.ps1`. It builds the app, starts the server on 3001, starts a cloudflared tunnel and opens the public `https://...trycloudflare.com` link. Keep that PowerShell window open: it is the server log, and Ctrl+C stops everything. Run it again after any frontend change.
3. The browser tab must be the **public link**, not localhost. Press G and check the small link under the QR code ends in `trycloudflare.com/?join=wings-e1`. If it says localhost, or the card says "Open Mise from the public link so phones can reach it", the judges' phones won't get in. If the script warned "No public link yet", see "The tunnel won't start" below.
4. Zoom the browser so the phone frame fills the projector height.
5. Press R. The header says "Last check", the order total is £252.12 and "Saving vs usual" is £30.96. No "Offline demo data" strip at the top (if you see it, the server is down).
6. Test the join with your own phone **on mobile data, not the venue wifi**. Press G, stand two or three metres from the projector and scan the QR. Type a test shop name and tap Join. The laptop should pop up "<your shop> joined with 3 cases" and the cases should go up. Then press R and check the pool is back to 9 shops and 31 cases. After R your phone can join again if you reload it.
7. Do one Refresh off stage. Check that:
   - the green "Live" dot appears next to the date.
   - the demo.ps1 window prints `[live] Checked JJ Foodservice wings: £17.99` and `[live] Fixture: Ipswich v Aston Villa tonight, 5:30pm`.
   - the weather chip says "Rain from 5pm". At 13:10 Open-Meteo had a 100% chance of rain from 5pm. If the chip says "Dry evening" instead, the learning line later will say 27%, not 22%. Read whatever it says.
   - the total is still £252.12. If it isn't, a live price moved. Use the numbers on screen, not the ones below.
8. Press R again, so the Refresh on stage is a fresh one.
9. Click once on an empty part of the page so the keys reach the app (they do nothing while a text box has focus).
10. Do Not Disturb on, other windows closed, the demo.ps1 window behind the browser.

The public link changes every time demo.ps1 runs. Always present from the link the script just opened, so the QR matches it. The pool closes at 8pm, so the countdown is never a problem during judging.

## The script

Say the first and last lines word for word. Everything in between can be your own words, but keep every sentence about Ali or about money.

| # | Time | Do | Say | Screen shows |
|---|------|----|-----|--------------|
| 1 | 0:00 | Nothing. The morning message is on screen. | **"Ali runs a chicken shop in Whitechapel. Every morning Ali guesses how many wings to order, and on a match night with rain, that guess costs money. Mise sends Ali one message instead."** | Ali's Chicken, Saturday 28 November, Last check |
| 2 | 0:10 | Click Refresh. | "Right now Mise is using Parallel to check three wholesalers' websites and tonight's TV listings." | "Checking prices", "Checking tonight's fixtures", "Checking the weather" |
| 3 | 0:17 | Point at the green dot. Tap the football chip. | "Live. Ipswich v Aston Villa tonight at 5:30, rain from 5. Here's the page Parallel found it on." | Live dot. The chip opens "Source:" and the listing site's name |
| 4 | 0:24 | Point at the wings line, then the totals. | "Six cases of wings. JJ Foodservice has them at £17.99 delivered. Ali's usual, Booker, charges £21.49. The whole order is £252.12, £30.96 less than Ali's usual suppliers." | Order 6 x 10kg case. JJ Foodservice, £17.99 a case. Save £21.00. Total £252.12, saving £30.96 |
| 5 | 0:36 | Tap the 6 on the wings line. Stepper down to 5. Tap "Quiet night". Tap "Order 5". | "Ali knows the shop. Last match night was quiet, so five, not six. One tap for the reason, and Mise learns from it." | Order 5. "Mise said 6". Total £234.13, saving £27.46 |
| 6 | 0:48 | Press G. Tap "Join with 5 cases". | "Nine shops nearby are already buying wings together. Ali joins with five cases. Four more cases and the price drops for everyone." | "Ali's Chicken joined with 5 cases". 10 shops in, 36 cases in, £15.49 a case. "4 more cases and it drops to £12.99 for everyone." |
| 7 | 0:55 | Point at the QR. Wait while the judges join. **When the price drops, stop talking for three seconds.** | "You all run chicken shops nearby now. Scan this, type your shop's name, pick how many cases, tap Join." Then, as names appear: "[Shop] is in with [N] cases." At the drop: "...and it's £12.99 a case. For everyone." | "<their shop> joined with N cases" for each phone. Shops and cases climb. At 40 cases £12.99 rolls in with "Down from £15.49". At 60 cases it drops again to £11.49 |
| 8 | 1:25 | Press S. | "Ali saves £52.46 today. And the group saved [read the number] between them." | Saved this week £52.46 (or £59.96 if the pool reached 60), from 1 order. The group saved |
| 9 | 1:35 | Press N. Point at the highlighted note under wings. | "Wednesday. Aston Villa v Everton, 8:15. Mise remembers Saturday: on match nights Ali's shop sells about 22% more wings, not 30%." | Wednesday 2 December. "Adjusted: on match nights your shop sells about 22% more chicken wings, not 30%." |
| 10 | 1:48 | Press S. Let the big number land. | **"Two orders, [read the big green number] back in Ali's pocket. Every shop that joins makes the price better for all of them."** | Saved this week, from 2 orders |

### The judge join (beat 7)

- This is the centre of the demo. Give it about 30 seconds.
- On their phone the judges see the live wings pool for "Shops near Ali's Chicken, E1", a "Your shop's name" box, a cases stepper that starts at 3 (1 to 20), and a "Join with 3 cases" button. After they join it says "You're in with N cases" and shows the live price.
- After Ali joins, the pool has 36 cases. A judge who leaves it on 3 cases takes it to 39, one short, so the next judge tips it to £12.99. Anyone who picks 4 or more tips it on their own. 24 more cases from the room takes it to £11.49.
- Each phone joins once. Joining again from the same phone changes nothing.
- Fill the wait with money, not mechanics: "Ali's usual price is £21.49 a case." "Every case you add pulls the price down for every shop in the pool."
- Names appear on the projector exactly as typed (up to 40 characters). Only read out names you've already seen.
- **Timebox: if the price hasn't dropped by 1:20, press P until it does and move on.** Don't wait for slow phones.

### Beats 8 to 10: what the numbers depend on

| Pool ends at | Saturday saving (beat 8) | The group saved (beat 8) | Week after N, dry Wednesday | Week after N, rainy Wednesday |
|---|---|---|---|---|
| £12.99 (40 to 59 cases) | £52.46 | £8.50 x cases in (40 cases: £340.00) | £79.92 | £83.42 |
| £11.49 (60 cases or more) | £59.96 | £10.00 x cases in (60 cases: £600.00) | £87.42 | £90.92 |

Wednesday's weather is live from Open-Meteo. At 13:10 it was a dry evening (49% chance, just under the 50% line). Read the big green number, not this page.

Beat 10, group card: pressing N starts a new day with a new pool, so the group card shows Wednesday's pool: 9 shops, 31 cases at £15.49, £186.00. The judges' joins aren't in it. Don't read it. If a judge asks, each delivery day is a new pool.

Wednesday's wings line: on a dry Wednesday Mise suggests 5 cases on a match night, the number Ali picked on Saturday. If you have a spare second in beat 9, say "and it orders five, not six."

## If something breaks

- **Phones can't open the QR link, or nobody joins within 20 seconds.** Press P. Each press adds one simulated shop nearby with 2 to 4 cases, and the same "joined with" note pops up. From 36 cases, two presses take it to 41 and the price drops to £12.99. Keep talking about the price.
- **A judge's phone says it can't reach the group buy.** The tunnel or the venue wifi dropped. Ask them to try mobile data, then use P.
- **Live dot stays grey after Refresh.** Say "that's the 1pm check" and keep going. The cached wings and oil prices are the ones Parallel found at 13:00 and the cached fixture is the same match, so every number in the script stays the same.
- **Refresh spins for a long time.** It gives up after 7.5 seconds and falls back to the last check. Keep talking about Ali through it.
- **"Offline demo data" appears at the top.** The server has stopped, so phones can't join either. The page keeps running on the seed data with the same numbers. Use P for the group buy, finish the demo, then restart demo.ps1.
- **The tunnel won't start before you go on.** Run `.\demo.ps1 -NoTunnel` (local only, at http://localhost:3001) and skip the QR. Use P for the group buy. Everything else is the same.
- **A key does nothing.** Click an empty part of the page and press it again.
- **Anything worse.** Press R and start again from beat 2.

## Numbers card

| Moment | Number |
|---|---|
| Order after Refresh | £252.12, saving £30.96 |
| Wings | 6 cases, JJ Foodservice £17.99 vs Booker £21.49, save £21.00 |
| After wings 6 to 5, Quiet night | £234.13, saving £27.46 |
| Pool before Ali | 9 shops, 31 cases, £15.49 |
| Ali joins | 10 shops, 36 cases |
| Price tiers | £15.49 from 20 cases, £12.99 from 40, £11.49 from 60 |
| Backup: P, P | 11 shops 39 cases, then 12 shops 41 cases, £12.99. Group saved £348.50 |
| Saturday after the drop | £12.99: order £209.13, saving £52.46. £11.49: order £201.63, saving £59.96 |
| Learning line on Wednesday | about 22% more chicken wings, not 30% (27% if Saturday's chip said Dry evening) |
| Savings screen (last S) | £79.92 to £90.92 from 2 orders, see the table above |

## Three questions judges will ask

**How is Parallel used?**
Every Refresh sends seven Parallel Search calls at once: wings and frying oil at JJ Foodservice, Booker and Brakes (each search locked to that supplier's own site), plus one for tonight's televised Premier League or England match. When a search result has no readable price, Mise calls Parallel Extract on the best product page. Plain code then reads the delivered price per case (it skips collection prices and "buy 10+" tiers) and the kick-off time. The source link sits on the chip. Each call has a 6 second timeout, and anything that fails falls back to the last check.

**What's real and what's simulated?**
Real: tonight's fixture and the wings and oil prices from Parallel, the weather from Open-Meteo, the order maths and the learning. Every judge who scanned the QR was a real phone joining the real pool on the server. From the seed file: Ali's shop and stock, the prices for chips, buns and boxes, Booker's wings price of £21.49, the pool's price tiers, and Wednesday's fixture. The nine shops already in the pool are simulated, and so is any shop P adds. Nothing is ordered, paid for or sent on WhatsApp. "Send order" writes a draft for Ali to copy.

**How does it make money?**
A small cut of every case bought through a group buy, paid out of the discount the group unlocks. Today's drop from £15.49 to £12.99 is £2.50 a case, so Mise can take a slice and every shop still pays less than buying alone. Suppliers get one big guaranteed order instead of a dozen small ones. A monthly fee for the morning message comes second. None of the billing is built yet.

## Rehearsal

Three full run-throughs out loud before judging, with a timer. Record one on your phone and watch it back. In at least one, a second phone joins through the tunnel on mobile data. In another, run the backup: no phones, P twice. Press R between every run.
