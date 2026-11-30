# Liberian Kickball: Scoring, Stats, Terminology and Cultural Context (for a live-score app)

Research note conventions: **Confidence** is given per claim: High = read in the full article (fetched); Medium = seen only in a search-result snippet, or a single local outlet; Low = snippet from a page that could not be opened, or inferred. American kickball (WAKA-style) appears only as labelled contrast. Research was capped at ~16 tool calls, and no Liberian rulebook was found online, so several questions remain open (see Gaps).

## How is the score kept? (runs, innings, line score, tie-breaks)

### Takeaway
Liberian press reports the score as a team total of **"home runs"**. In Liberian usage a scored run is called a "home run" (e.g. "won 5-3 in home runs"). Games run over innings, with seven regulation innings and extra innings confirmed for the 2025/26 County Meet final. A tie after extra innings was settled by a **"shootout"** that turned on whether a kicker reached first base. Reports almost never print a line score by inning. They mention, at most, the inning in which key runs came.

### Cited Findings
- **Score unit = "home runs".** "God's Favor Kickball Club ... winning the grand final 5-3 in home runs" (2025 LKF-Margibi Jamboree, 7 Apr 2025). — [FrontPage Africa, C. C. Walker](https://frontpageafricaonline.com/liberia-gods-favor-kickball-club-clinches-2025-jamboree-championship/) (High)
- Same convention in LKF league reports: "CYE outclassed bottom side Mighty Giants Sisters 5-0 home runs"; Blackton Town beat God's Anointed 5-4; one 0-0 draw (Angel of the Sky/ASK Sisters v Vision Sisters). The report gives only team totals: no named scorers, catches, outs or pitchers. — [FrontPage Africa, L. Dodoo, 4 May 2021](https://frontpageafricaonline.com/lkf-league-blackton-upset-gods-anointed-amazon-beaten-by-success/) (High)
- More examples in the same "X-Y home runs" format: Shooting Star 2-1 CYE (2025 NLA-LKF National League); Tewor United Sisters 5-2 Sinje (Grand Cape Mount league); Aries 6-1 God's Anointed, "Assata Kamara scored three home runs across the first three innings". — [FrontPage Africa (Shooting Star)](https://frontpageafricaonline.com/liberia-shooting-star-shocks-cye-as-destiny-aries-kc-dominate-in-nla-lkf-kickball-league/); [FrontPage Africa (Tewor)](https://frontpageafricaonline.com/liberia-tewor-united-sisters-storm-to-early-lead-signal-title-ambitions-in-cape-mount-kickball-league/); [The New Dawn (Aries)](https://thenewdawnliberia.com/aries-ask-sisters-thru-to-lkf-grand-final/) (Medium: search-snippet level)
- **Scores are low.** In the reports found, scores range from 0-0 to 6-1. Draws (0-0, 1-1) happen and the league awards "points" for results. — [FrontPage Africa 2021](https://frontpageafricaonline.com/lkf-league-blackton-upset-gods-anointed-amazon-beaten-by-success/); [FrontPage Africa, Jan 2026](https://frontpageafricaonline.com/margibi-girls-clinch-kickball-crown-after-dramatic-shootout-victory/) (High)
- **Innings.** 2025/26 National County Sports Meet kickball final (SKD Sports Complex, 18 Jan 2026): Margibi v Grand Cape Mount was "level 1-1 through seven regulation innings", then "extra innings". Margibi scored first and Cape Mount equalised in the **sixth inning**. — [FrontPage Africa, C. C. Walker](https://frontpageafricaonline.com/margibi-girls-clinch-kickball-crown-after-dramatic-shootout-victory/) (High; seven innings confirmed for this one match only)
- **Tie-break "shootout".** After scoreless extra innings, the final "was decided by a shootout": Cape Mount's kicker failed to reach first base and Margibi's kicker reached first base. The article does not explain the format (number of kickers, rounds). — [FrontPage Africa, Jan 2026](https://frontpageafricaonline.com/margibi-girls-clinch-kickball-crown-after-dramatic-shootout-victory/) (High for the fact; format unknown)
- Other outlets call the same tie-break "penalties": Margibi won "2-1 on penalties after a 1-1 draw". A 2023/24 County Meet kickball final (Rivercess v Nimba) was also reportedly decided "on penalties". — search-result summary covering [FrontPage Africa (Maohs/Bassa)](https://frontpageafricaonline.com/liberia-maohs-missed-penalty-hands-lofa-county-meet-title-bassa-wins-kickball-championship/) and [News Public Trust (Rivercess)](https://newspublictrust.com/sports-cestos-girls-of-rivercess-crowned-kickball-champions-in-the-narional-county-meet) (Medium/Low; **conflict in wording**: "shootout" with first-base outcome vs "2-1 on penalties", which may be the same thing described differently)
- **Possible "halftime" anomaly.** A News Public Trust snippet on the LKF League-2 playoff says Ayounda KC won "after a goalless home run at halftime". The page could not be opened (hosting "Account Suspended"). — [News Public Trust (snippet only)](https://newspublictrust.com/sports-liberia-kickaball-2-promotional-playoff-national-championship) (Low; may be loose football-style writing, and it conflicts with the inning structure reported elsewhere)
- Reports sometimes say *when* key runs came: "Williams' lone home run in the second inning ... secured Fuamah Girls KC championship ... 1-0"; "God's Anointed led up to the last inning before Blackton Town stole the show with a late strike." — [News Public Trust (snippet; page suspended)](https://newspublictrust.com/sports-liberia-kickball-fiesta-beatrice-williams-home-run-secures-fuamah-girls-kc-1st-ever-lkf-league-championship) (Low/Medium); [FrontPage Africa 2021](https://frontpageafricaonline.com/lkf-league-blackton-upset-gods-anointed-amazon-beaten-by-success/) (High)
- *Contrast (American kickball, not Liberia):* US rec-league rules use three outs per half-inning, usually a fixed number of innings or a time limit, and pitch/strike/foul counts (e.g. "four strikes, four fouls ... equal four as an out"). — [Univ. of Wyoming intramural rules](https://www.uwyo.edu/rec/intramural-sports/_files/docs/rules/kickball.pdf); [Alexander City AL adult rules](https://www.alexandercityal.gov/media/19626)

### Inferences
- The app's scoreboard should call the scoring unit a **"home run" (HR)**, not "run". A score like "5-3" reads naturally as "5-3 in home runs". An internal per-inning table (top/bottom by inning) is still worth recording, because press notes when runs came ("sixth-inning equaliser") even though no published line score was found.
- The scorer desk needs: regulation innings (default 7, configurable), **extra innings**, and a separate **shootout/penalties** tie-break phase with per-attempt success/fail (kicker reached first base or not), so the result can be shown as "1-1 (2-1 pens)". League games can end **drawn**, so draws and points tables are needed; knockout games need the tie-break.
- Because scores are low (often 0-2 HR per team), single events (each home run, and who scored it) carry a lot of narrative weight in reports.

### Gaps
- No Liberian scoresheet or official inning-by-inning line score was found online.
- Inning count is confirmed only for the 2025/26 County Meet final (7). League innings, outs per inning, and the strike/foul/ball count are unconfirmed.
- The shootout/penalty format (number of attempts, who kicks, what counts as success beyond "reached first base") is unknown.
- It is unclear whether "home run" in Liberian usage means any run scored or only an inside-the-park/over-the-fielders hit that scores the kicker. Press usage ("scored three home runs across the first three innings", "13 home runs in the league") is consistent with it meaning any run a player scores, but no rulebook confirms this.

## What individual stats and awards are tracked or praised?

### Takeaway
The recurring individual honours in Liberian kickball are **MVP**, **Best Pitcher**, **Highest Home Runner / Highest Home Run award** (top run scorer), and **Best Coach**. Season home-run tallies per player are reported. No "Best Catcher" award and no catch/out ("pegging") stats were found in the press.

### Cited Findings
- 2025 LKF-Margibi Jamboree awards: **Mawein Sackie (God's Favor KC): MVP & Best Pitcher**; **Mary Holder: Highest Home-Runner**; **Isaac Kaine: Best Coach**. — [FrontPage Africa, 7 Apr 2025](https://frontpageafricaonline.com/liberia-gods-favor-kickball-club-clinches-2025-jamboree-championship/) (High)
- Sports Writers Association of Liberia (SWAL) awards, June 2026: Joan Smith (Royal Sisters KC) Kickball MVP; Anna Sanoe (Destiny KC) Best Pitcher; Jessica Togbah (ASK Sisters KC) "Highest Home Run Award". — [AllAfrica/SWAL awards](https://allafrica.com/stories/202606260212.html) (Medium: from search summary, not fetched)
- National County Sports Meet roundup: Cecelia Aquay (Rivercess) "MVP & Highest Home Runner"; Princess Kortuyah (Rivercess) "Best Pitcher" (year not seen). — [News Public Trust](https://newspublictrust.com/sports-cestos-girls-of-rivercess-crowned-kickball-champions-in-the-narional-county-meet) (Low: snippet; site suspended)
- Season home-run tally reported for an individual: Beatrice Williams "finished with 13 home runs in the league" (Margibi 2nd Division 2024-25). — [News Public Trust (snippet)](https://newspublictrust.com/sports-liberia-kickball-fiesta-beatrice-williams-home-run-secures-fuamah-girls-kc-1st-ever-lkf-league-championship) (Low/Medium)
- Another awards list: "Patience Sackie - Vision Sisters" as Kickball MVP (2025). — search-result summary, source page not confirmed (Low)
- A search for "Best Catcher" in Liberian kickball found nothing. — searches run for this note (negative finding, Medium)

### Inferences
- Minimum per-player stats for the scorer desk: **home runs scored** (feeds "Highest Home Runner") and enough pitching data to support **Best Pitcher**. Pitching data could be outs or innings pitched, or home runs conceded while pitching; which of these voters use is unknown. MVP is voted or chosen by organisers, so the app could support an awarded "MVP" field rather than compute it.
- Recording **catches (fly-outs)** and **throw-outs/"pegs"** is low cost and could feed a Best Pitcher/fielder narrative. These are not confirmed as stats Liberians track, so treat them as optional extras.

### Gaps
- No evidence on how MVP or Best Pitcher is decided (votes, stats).
- No evidence that "pegging" (hitting a runner with the ball) is a legal out in Liberian kickball, or what Liberians call it. *Contrast:* at least one American rulebook forbids throwing at runners — [Alexander City AL](https://www.alexandercityal.gov/media/19626).

## Terminology used by players, commentators and press

### Takeaway
Liberian English press uses baseball vocabulary plus some football vocabulary: **home run(s)** (the scoring unit), **inning(s) / regulation innings / extra innings**, **kicker**, **pitcher**, **first base**, **the plate**, **shootout / penalties**, **draw / deadlock**, **points**, **KC** (= Kickball Club, in team names), **Jamboree**, **Super Cup**, **Highest Home Runner**. No distinctive Liberian slang for outs or kicks was found.

### Cited Findings
- FrontPage Africa final report uses "run", "innings", "regulation innings", "extra innings", "draw", "deadlock", "shootout", "kicker", "first base", "group stage", "points". It does not use "out" or "pitcher". — [FrontPage Africa, Jan 2026](https://frontpageafricaonline.com/margibi-girls-clinch-kickball-crown-after-dramatic-shootout-victory/) (High)
- AP: "A pitcher throws the ball across home plate, and the kicker runs toward first base". The AP photo caption says a kickball pitcher "winds up". — [AP via Courthouse News, 18 Jul 2025](https://www.courthousenews.com/in-liberias-version-of-baseball-there-are-no-bats-and-no-men/) (High)
- Africanews uses "the plate", "kick-off". — [Africanews, 18 Jul 2025](http://www.africanews.com/2025/07/18/kickball-a-unique-fusion-of-football-and-baseball-for-girls-in-liberia/) (High)
- "Jamboree" = off-season LKF-Margibi sub-association tournament held before the Super Cup and the league. Team names use the "KC" suffix (God's Favor KC, Future Girls KC). — [FrontPage Africa, Apr 2025](https://frontpageafricaonline.com/liberia-gods-favor-kickball-club-clinches-2025-jamboree-championship/) (High)
- Football-style phrasing appears in reports: "upset", "late strike", "goalless ... at halftime" (the last from a snippet only). — [FrontPage Africa 2021](https://frontpageafricaonline.com/lkf-league-blackton-upset-gods-anointed-amazon-beaten-by-success/) (High); [News Public Trust snippet](https://newspublictrust.com/sports-liberia-kickaball-2-promotional-playoff-national-championship) (Low)

### Inferences
- UI labels should be "Home runs", "Inning", "Kicker", "Pitcher", "Extra innings", "Shootout/Penalties". Avoid US-only terms such as "at-kick" unless confirmed.

### Gaps
- No source defines Liberian names for outs (fly-out/catch, force-out, tag), fouls or strikes, nor any vernacular slang (Liberian Kolokwa terms). Interviews with LKF officials or commentators (radio commentary) would be needed.

## Positions on the field and their names

### Takeaway
Only **pitcher** and **kicker** are confirmed in Liberia-specific sources, plus the base terms **home plate** and **first base**. The AP says the game follows baseball rules, so baseball positions (catcher, basemen, fielders) are likely but **unconfirmed**.

### Cited Findings
- "Kickball in Liberia has the rules of baseball but there are no bats", and players kick a soccer ball, not the larger lightweight ball used elsewhere. — [AP via Courthouse News](https://www.courthousenews.com/in-liberias-version-of-baseball-there-are-no-bats-and-no-men/) (High)
- Pitcher, kicker, home plate, first base all appear in AP and FrontPage Africa coverage. — [AP via Courthouse News](https://www.courthousenews.com/in-liberias-version-of-baseball-there-are-no-bats-and-no-men/); [FrontPage Africa](https://frontpageafricaonline.com/margibi-girls-clinch-kickball-crown-after-dramatic-shootout-victory/) (High)

### Inferences
- Model the fielding positions on baseball (P, C, 1B, 2B, 3B, SS, LF, CF, RF) but keep the field-player count configurable.

### Gaps
- Number of players per side, whether a catcher exists, and position names are not documented in sources found.

## Kicking order and substitutions

### Takeaway
No Liberia-specific source was found on kicking order (batting-order equivalent) or substitution rules.

### Cited Findings
- None Liberia-specific. *Contrast (American):* US rec rules typically fix a kicking order and limit pitches per kicker (e.g. "maximum of 3 pitches per kicker") — [Univ. of Wyoming](https://www.uwyo.edu/rec/intramural-sports/_files/docs/rules/kickball.pdf).

### Inferences
- Because the AP says Liberia uses "the rules of baseball", a fixed kicking order is plausible. The app should support an ordered lineup with substitutions, without enforcing re-entry rules.

### Gaps
- Kicking order, roster size, substitution/re-entry rules: all unknown.

## Federation and rulebook

### Takeaway
The governing body is the **Liberia Kickball Federation (LKF)**. Its president is Emmanuel (Surprise) Whea and its Secretary General is Abu G. Fofana. It runs a National League (First and Second Divisions, plus county sub-associations). **No published LKF playing rulebook was found online.** The federation has a constitution (see below) and a disciplinary code, but its playing rules are not public.

### Cited Findings
- LKF National League with First and Second Divisions, launched 8 Mar 2025. Venues include the SKD Sports Complex and Nancy B. Doe Sports Ground (Kakata). The SG says the federation has been accused of partiality in imposing penalties. — [FrontPage Africa, 4 Apr 2025](https://frontpageafricaonline.com/liberia-kickball-league-intensifies-with-thrilling-matches-this-weekend/) (High)
- County sub-associations exist (LKF-Margibi Sub-association runs the Jamboree, Super Cup and league; there is a Grand Cape Mount division). — [FrontPage Africa](https://frontpageafricaonline.com/liberia-gods-favor-kickball-club-clinches-2025-jamboree-championship/) (High); [FrontPage Africa (Garwula/Cape Mount)](https://frontpageafricaonline.com/liberia-garwula-takes-early-lead-in-lkf-grand-cape-mount-county-division/) (Medium)
- At its 6th Congress (June 2026) the LKF kept a constitutional clause requiring presidential candidates to be married. Congress created a female VP for finance and gender affairs and a VP for international affairs. — [AllAfrica](https://allafrica.com/stories/202606260211.html) (Medium: search summary)
- In 2019 the federation suspended and fined 16 people (players and technical staff) for breaching league rules after the County Meet. — search-result summary (Medium; source page not fetched)
- Former minister Augustine Ngafuan called for legal protection of kickball as a "Liberian innovation". — [AllAfrica, Jun 2026](https://allafrica.com/stories/202606260213.html) (Medium: headline only)
- International growth: kickball confirmed for the All-African Games from 2026, announced in Freetown on 5 Feb 2026. The LKF was asked to lead promotion across the Mano River Union. Liberia was invited to a global kickball event in Mexico (May 2026). — [AllAfrica/FrontPage Africa, 6 Feb 2026](https://allafrica.com/stories/202602060290.html) (High); [AllAfrica, May 2026](https://allafrica.com/stories/202605040317.html) (Medium)

### Inferences
- All-African Games inclusion will probably force a written, standardised rulebook, and one may exist privately. The app's rule parameters (innings, tie-break) should be configurable per competition.

### Gaps
- LKF playing rules (innings, outs, strikes/fouls, tie-break, roster) are not online. The best route is to ask the LKF Secretariat or the Ministry of Youth and Sports directly. The LKF's social media was not checked.

## Cultural context: history, gender, schools, County Meet, diaspora

### Takeaway
Kickball came to Liberia in the 1960s. The usual origin story names Peace Corps volunteer Cherry Jackson at an all-girls school in Monrovia (1964). The National Kickball League was founded in 1994, during the civil war (AP: "aftermath"), as a women-only league for reconciliation. Kickball is now called Liberia's second most popular sport and its main/only national women's sport. Men run it (coaches, referees, officials), and players say pay is poor. It is a headline discipline at the National County Sports Meet, and diaspora play exists in North America.

### Cited Findings
- 1964: Peace Corps volunteer Cherry Jackson taught girls at an all-girls school in Monrovia. She tried baseball and found they were better kicking the ball. The sport is now second most popular after soccer. — [AP via Courthouse News](https://www.courthousenews.com/in-liberias-version-of-baseball-there-are-no-bats-and-no-men/) (High); same in [Africanews](http://www.africanews.com/2025/07/18/kickball-a-unique-fusion-of-football-and-baseball-for-girls-in-liberia/) (High)
- National Kickball League founded in 1994, women-only, to bring people together for peace messages: "We needed to unite them before the peace messages could be communicated" (Emmanuel Whea). — [Africanews](http://www.africanews.com/2025/07/18/kickball-a-unique-fusion-of-football-and-baseball-for-girls-in-liberia/) (High)
- "When you're a girl growing up in Liberia, you will play kickball" (Whea). "In Liberia, (kickball) is our tradition" (Perryline/Patricia Jimmie). AP describes it as the only women-only professional kickball league. — [AP via Courthouse News](https://www.courthousenews.com/in-liberias-version-of-baseball-there-are-no-bats-and-no-men/) (High; the AP text spells the player's first name both ways)
- Men lead the league as coaches, referees and officials. Women are encouraged to coach but often face family obstacles. Player Saydah Yarbah (29, 10 years playing) says pay is "not even near" male athletes'. — [AP via Courthouse News](https://www.courthousenews.com/in-liberias-version-of-baseball-there-are-no-bats-and-no-men/) (High)
- Played in "schoolyards, public squares, and dirt fields". Players credit it with steering youth "away from negative activities". — [Africanews](http://www.africanews.com/2025/07/18/kickball-a-unique-fusion-of-football-and-baseball-for-girls-in-liberia/) (High)
- Facilities are poor. League matches are played on a poorly maintained outer field at SKD, and the sport is described as "Liberia's only national all women's sport". — [AllAfrica/"From Dust to Disgrace", Jul 2025](https://allafrica.com/stories/202507010354.html) (Medium: search summary)
- National County Sports Meet: kickball is a girls' competition between counties with group stage, quarterfinals, semifinals, third-place playoff and final. 2025/26 champion: Margibi (beat Grand Cape Mount in a shootout). Players protested over incentives before the final. — [FrontPage Africa, Jan 2026](https://frontpageafricaonline.com/margibi-girls-clinch-kickball-crown-after-dramatic-shootout-victory/) (High)
- School competition: Mount Zion Christian Academy won a "double" at the inaugural "Who Owns 72nd" tournament (Nov 2025). Whether kickball was one of the two titles was not verified. — [AllAfrica](https://allafrica.com/stories/202511190282.html) (Low)
- Diaspora: the North America Liberian Women's Kickball Association (NALWKA) partnered on kickball at the Midwest Diaspora Cup (Minnesota, July 4th weekend 2026), with teams including Brooklyn FC and Minnesota Strikers. — [GoTeamLiberia](https://www.goteamliberia.com/2026/07/03/midwest-diaspora-cup-july-fourth-weekend/) (Medium: search summary)
- Regional spread: Liberia introduced kickball to Sierra Leone through sports diplomacy (2025). — [AllAfrica, Jul 2025](https://allafrica.com/stories/202507110329.html); [AllAfrica, Aug 2025](https://allafrica.com/stories/202508080187.html) (Medium)

### Inferences
- Fans are likely to follow clubs (KC teams) in the LKF league and counties at the County Meet. A live-score app should treat county teams and club teams as distinct competition types.
- Origin dates in sources (1960s/1964) are consistent. The founding of the league (1994) is a separate event and should not be confused with when the sport began.

### Gaps
- No academic study of why the game became gendered female was found. The AP's explanation (sport introduced to girls who lacked sports, then cultural tradition) is the only one sourced.
- Diaspora rules pages (NALWKA or European associations) were not found.
- County Meet kickball format details (innings, roster) are unpublished.
