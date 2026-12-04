# House of Fortune: what it needs from the shared town systems

Status: **documented, not implemented** (user instruction, 4 Dec 2026). The venue provides the physical places (anchors);
the shared town agents provide every system below. Nothing here may be duplicated inside the venue.

All anchors are in `src/world/config/houseOfFortune.json` → `anchors`, in the venue's local frame (metres from the footprint
centre; +z = front, +x = right when facing the front). Turn them into world positions with `toWorld()` in
`src/world/config/houseOfFortune.ts`, using the placement V04 gives the component.

## Anchors the venue provides

| Anchor id | What it is | Used by |
|---|---|---|
| `mithu_station` | Mithu's table (fortune chest, cards, bell); `.mithu` = the bird's perch; `.visitor` = where the visitor stands (outside the veranda edge, facing the table) | free parrot fortune, Mithu's animations later |
| `free_tarot_station` | The "Your Card for the Evening" table; `.visitor` = standing spot | free card of the evening |
| `tarot_room` | Room centre (table); `.reader_seat`, `.visitor_seat` (facing each other); `.door` = `tarot_door` | paid tarot consultation |
| `astrology_room` | Desk centre; `.astrologer_seat`, `.visitor_seat`; `.door` = `astrology_door` | paid astrology consultation |
| `booking_point` | Lectern at the centre of the veranda; `.board` = the "Now serving · अब बारी" board on the wall | booking, queue tokens, "now serving" display |
| `waiting_seats` | Four seats on two benches either side of the booking point | queue / waiting |
| `queue_start` | Door + 0.5 m: the layout's `fortune_queue` (6 people, in the naula pocket) starts here | queue |
| `sounds` | `parrot_chirp`, `brass_bell`, `card_shuffle_public`, `card_shuffle_room` (private), `page_turn` (private), `wind` | shared audio |
| zones | `veranda` (public), `tarot_room`, `astrology_room` (private), as boxes | access control, presence |

## Needs

1. **Private, access-controlled one-to-one voice per room.** One channel per room (`tarot_room`, `astrology_room`), joined
   only by the booked visitor and the reader; walls and doors do not make audio private. Nobody else, inside or outside,
   hears it. Spatial voice elsewhere in the venue must not leak into the rooms and vice versa.
2. **Private text chat** for the same pair, per session, with the same access control.
3. **Mute and session timer.** Mic mute for both sides; a visible session timer (booked length, warning before the end,
   graceful end). Reader can end a session.
4. **Reader availability, booking and queue tokens with notifications.** Readers set availability; visitors book a slot or
   take a virtual queue token at `booking_point`; notification when it is their turn (in town and, if the visitor allows,
   outside); the "Now serving" board shows the current token. The physical queue (`queue_start`, 6 people) is only a
   visual; the token is the truth.
5. **Secure birth-details form with minimal retention** (astrology). Date, time and place of birth, collected only for the
   booked session, under India's Digital Personal Data Protection Act 2023: clear notice and explicit consent for this one
   purpose; purpose limitation (no marketing, no profiling); visible to the astrologer only during the session; deleted
   automatically when the session ends (or within a short, stated grace period if the visitor asks for a written chart);
   a way to withdraw consent and to ask for deletion earlier; no copies in logs or analytics.
6. **English and Hindi.** All venue text is bilingual: signs are already painted in both; the free-card texts
   (`src/world/config/tarotCards.json`) and Mithu's fortunes (`src/world/config/mithuFortunes.json`) carry `en` and `hi`.
   The UI language switch is shared.
7. **Payments** for consultations (and any later paid items), handled centrally; the venue never sees payment details.
8. **One free fortune and one free card per visitor.** Mithu's fortune (`mithu_station`) and the card of the evening
   (`free_tarot_station`) are free once per visitor per visit (definition of "visit" to be agreed: per day is suggested).
   Needs visitor identity and a per-visitor counter.
9. **Shareable cards.** A downloadable/shareable image of the free card (card art from the public-domain atlas + its text in
   the visitor's language + the venue's name) and of Mithu's fortune slip. Rendered by a shared service, not in the venue.

## Content and safety notes for the shared systems

- Texts are **drafts**, to be reviewed by a professional reader; framed as entertainment and personal reflection, never
  as prediction; no health, money, legal or remedy claims. The UI should show the framing line from the JSON files.
- The free stations are independent of how interpretations are delivered: the venue only shows cards on the table;
  which card a visitor gets and how its text appears (panel, voice, card image) is the shared system's choice.
- Readers may use their own avatars; the seats are positions, not character bindings.
- Sound levels: the venue's sound positions are soft and local (no announcements, no music) so the neighbouring shops and
  the naula stay quiet.
