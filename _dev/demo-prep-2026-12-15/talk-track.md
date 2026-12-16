# GCSP Buddy demo, 16 December 2026: run sheet and talk track

Site: https://gcsp-buddy-dev-web.onrender.com/gcsp/ . Use one browser window per person (or private windows):
Presenter, Paula, Alex, Jordan, Greg. Sign-in is a picker of people, no password.

## Before the client joins (10 minutes ahead)
1. Open the site once to wake Render (the first load after idle can take about 30 seconds).
2. Warm-up (about 5 minutes ahead): Presenter **Start again**, set Paula's Same again, **Release tomorrow's cars**, wait for the offers. The first release after idle is the slowest, so this makes the real one quicker.
   Then Presenter: **Start again**, then **Confirm**. It should read "Day 1 ... Waiting for preferences", no cars released.
   The reset clears preferences you set in earlier rehearsals, so do steps 3 to 5 live (or just before, if you'd rather).
3. Sign Paula, Alex, Jordan and Greg in, in their own windows.

## Run sheet (about 12 minutes)

| # | Who | Click | Say |
|---|---|---|---|
| 1 | Presenter | Show the day bar | "This is the scheme's clock. Each morning, new cars are released to employees." |
| 2 | Paula | Your cars, then **Same again, please!** | "Paula loves the 3 Series Touring. One click: find me the same again." |
| 3 | Alex | **Body**: Saloon, Touring / Estate. **Fuel**: Petrol. Tap **Economy** and **Comfort** (each defaults to "A bit of both"). **Done**. **Engage Buddy** (it needs 3 categories set; the button says how many more) | "Alex wants something different, and tells Buddy what matters in plain words, not a spec sheet." |
| 4 | Jordan | Leave Buddy off. Optionally **Start a new order** | "Jordan prefers to choose. Buddy is opt-in; the manual route is still there." |
| 5 | Presenter | **Release tomorrow's cars**, wait about 20 seconds | "Overnight, a hundred cars across seven model lines are released. Watch what happens." |
| 6 | Presenter | Allocation counts, then open **Car suitability** | "Buddy checked all hundred cars against every engaged employee: scheme, points, eligibility, preferences. Two cars held, the rest stay open for everyone else." |
| 7 | Paula, Alex | **View held offer**, then **View offer** | "The car is held for them, with a clear deadline. Here's why it suits them and what the tradeoffs are." |
| 8 | Presenter | **What happened**, **View email** | "And they got an email. No one had to log in and race for the car." |
| 9 | Jordan | Your cars | "Nothing pushed at Jordan, who stays in control." |
| 10 | Greg | **How releases are going** (Greg lands here) | "This is Greg, the ordering lead. Twelve weeks of releases, about a hundred cars each; the bar marked Today is the one we just ran, and its cars are still to place." |
| 11 | Greg | **Next order** tab | "And it says what to order next, and why. Everything else Greg had is one click away under Cases, policy and detail." |

## Talk track (inspiration, not a script)

**Open, the problem.** Today a car release is a scramble. Cars go live, employees race to claim them, the ones who
miss out try again next week, and some cars sit unclaimed. Greg, who orders the fleet, works from spreadsheets and
guesswork about what people actually want.

**The idea.** Give every employee a buddy that knows what they want and watches every release for them. Employees say
what matters once. Buddy does the checking, holds a car that fits, and asks them to say yes.

**Three people, three ways in.**
- Paula: "Same again." The easiest possible preference: the current car is the brief.
- Alex: a fresh set of preferences, in plain language: body, fuel, comfort, economy.
- Jordan: no Buddy at all. Choice is preserved; this isn't forcing anyone down a path.

**The release.** One click on the scheme clock. Buddy evaluates every car for every engaged employee against the real
rules: scheme, grade, points allowance, eligibility, collection dates. The suitability grid is the evidence: you can
see exactly why each car did or didn't match.

**The offer.** A held car, a deadline, and a straight explanation: what's better, what's the tradeoff, and the points.
The employee decides. If they decline, they tell us why, and that feeds Greg.

**Greg's view, the payoff.** Over twelve weeks Buddy's share of placed cars has climbed, and cars left on the forecourt
have fallen. Greg can see where demand outruns supply (electric and the Touring) and why people say no. And the next
order is a recommendation with reasons, not a guess.

**Close.** Fewer unclaimed cars, less racing, better fit, and ordering driven by what employees actually want. The
adapters are designed to plug into BMW's own systems; what you saw runs on the same engine end to end.

## If something goes wrong
- A screen looks stale: click its **Refresh** button (screens also update on their own every 30 seconds).
- After **Release tomorrow's cars** the presenter shows three steps (cars released, Buddy checking, offers held) and checks every few seconds by itself. If it still says "Buddy is checking every car" after a minute, click **Refresh**.
- Release shows no offers: open **Car suitability** and talk through the reasons; that is the transparency story.
- Anything stuck: Presenter **Start again**, then redo steps 2 to 5 (about 3 minutes).
- Say "the people and history here are a prepared scenario" if asked; the screens deliberately don't label it.

## Verified on live, 15 Dec 12:30
- Paula, Same again: offered the Touring 320i in Alpine White, "The same model and specification as your current car, as you asked", no tradeoffs.
- Alex (Saloon/Touring, Petrol, Economy, Comfort): offered the 1 Series Sports Hatch 120 in Frozen Pure Grey, 300 fewer points.
  Alex's allowance (1,000) rules out the 1,100-point 3 Series, so the Hatch is Buddy's best fit. Say so: "Buddy respects the allowance."
- Jordan: nothing from Buddy. Greg: 12 weekly bars plus "Today"; Placed by Buddy up from 50% to 79%.
- Screens no longer blank and jump to the top on the 30-second refresh.
- Live scenario left reset (Day 1, waiting for preferences).

## Verified on live, 15 Dec 20:30 (100 cars a release, 7 model lines)
- Three full runs, six releases of 100: no API restart. Release appears in about 10 s; Paula's offer lands in about 20 s.
- Paula, Same again: BMW 3 Series Touring 320i in Alpine White, "The same model and specification as your current car, as you asked", no tradeoffs.
- Alex (Saloon/Touring, Petrol, Economy, Comfort): BMW 2 Series Coupe (220i or 230i), 800 points, 300 fewer than now. Tradeoffs shown:
  110 litres less boot and a different body style. Say: "Buddy respects the 1,000-point allowance; no Saloon or Touring fits it today, so it
  offers the closest fit and tells Alex exactly what's different."
- Jordan: nothing from Buddy. Greg: 12 weekly bars of about 100 plus Today; Placed by Buddy up from about 47% to 79%.
- You can run up to 5 releases per Start again (500 cars). A sixth click errors; use Start again.
- Each Start again adds about 14 to 27 MB to the 256 MB database and nothing clears old runs: keep to a handful of resets.
