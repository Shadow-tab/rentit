# Rental checkout and digital handover

A renter selects dates and a deposit arrangement, then reviews a server-generated quote before sending a request. Availability uses exclusive return dates. Published inventory, owner blocks, active reservations, disabled categories, ownership, and a positive refundable deposit are checked on the server. The booking stores the daily rate, deposit and fee basis points. Changing the listing price does not change an existing booking.

The simulated arrangement defaults to a 2.5% service fee. Set `RENTIT_SIMULATED_FEE_BPS` on the server to override it for future bookings. Direct owner arrangements have a zero platform fee. Checkout shows subtotal, deposit, fee, total commitment and rental expense assuming a full deposit refund.

## Decisions and records

- The owner accepts or rejects a pending request. The renter can cancel a pending request, and either participant can cancel after acceptance and before anyone acknowledges the deposit. Once an acknowledgement exists, a cancellation requires a dispute decision.
- Both participants acknowledge the deposit separately. Together their acknowledgements record the simulated receipt or direct deposit acknowledgement. There is no real payment, custody, escrow, guarantee or transfer.
- Both participants complete synthetic demo verification before pickup. The workflow records only status and timestamps. There is no NADRA integration or collection of identity numbers or documents.
- Each participant checks equipment condition and accessories and can record damage notes. Pickup and return each require two separate confirmations.
- After return, both participants acknowledge deposit resolution. This records a simulated release or confirms the direct arrangement and completes the rental.
- Either participant can open a dispute once at least one participant acknowledges the deposit. While a dispute is open the reservation continues to block the dates and ordinary deposit release stops. A separately authorized administrator can resume a rental, cancel before pickup, or close a returned rental with a reason. Administrative terminal decisions release the demo deposit in the simulated ledger. Direct funds remain between the parties.

The PostgreSQL exclusion constraint still rejects concurrent overlapping acceptances. A database trigger also blocks invalid status changes for digital rentals. Ledger, terms and timeline rows reject edits. Existing booking snapshots and older rental records are retained.

## Private photos

Each booking participant can attach one optional equipment photo per pickup, return or dispute stage. The server checks format and dimensions, re-encodes to WebP without metadata, and stores bounded images in PostgreSQL. Photo responses require a participant session or an administrator reviewing an open case. They are private and non-cacheable. Keep faces, identity documents and financial details out of this workflow. Photos are separate from public listing images. There is no handover code or review submission in this phase.

## Development

On the approved development database, apply the reviewed migration with `RENTIT_CONFIRM_DEV_DB=yes npm run db:migrate`. Use `RENTIT_CONFIRM_DEV_DB=yes npm run db:verify` against the local app to verify booking isolation, state guards, concurrent overlap checks and simulated handover. The test cleans up its synthetic records.
