# E-Matdaan — Online Voting System Prototype

> **"Every vote counts. Now from anywhere."**  
> **Transdisciplinary Project (TDP), Computer Science** — *"The Future of Democracy: Online Voting Systems"*  
> **Supervisor:** Dr. Pawan Bhambu  
> **Team:** Ankit Rahi, Nagesh Vijay Sargar, Rishabh Kumar, Tanishika Pal, Ayushi Kumari

> **Academic Prototype Notice:** Identity checks (Aadhaar, DigiLocker, OTP delivery, biometrics, face scan) are **SIMULATED**. Never enter real Aadhaar or personal ID numbers. Uses a real SHA-256 **tamper-evident ledger** (not "tamper-proof") and Web Crypto RSA-OAEP 2048 encryption.

---

## Quick Start (Local Demo Mode)

The app works out-of-the-box with `localStorage` + Web Crypto API (no backend setup required):

```bash
npm install
npm run dev
# Open http://localhost:5173
```

To upgrade to the full Supabase backend, copy `.env.example` to `.env`, set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`, apply `supabase/migrations/001_schema_rls.sql`, deploy the Edge Functions in `supabase/functions/`, and open `/setup` to click **"Initialise demo data"**.

---

## Demo Credentials

| Role | Credentials | Notes |
|------|-------------|-------|
| **Unregistered Voters** (for `/register`) | `EMD1000036` – `EMD1000040`, Aadhaar last 4 = `0036` – `0040` | Also shown in collapsible box on `/register` |
| **Registered Unvoted Voters** (for `/login`) | `EMD1000031` – `EMD1000035` (`voter1@ematdaan.demo` .. `voter5@ematdaan.demo` / `Voter@123`) | OTP is displayed in the **"Demo OTP (simulated SMS)"** toast |
| **Admin** (`/admin/login`) | `admin@ematdaan.demo` / `Admin@123` | Full election, threat, tamper & audit control |
| **Trustees** (`/admin/login`) | `trustee1@ematdaan.demo`, `trustee2@ematdaan.demo`, `trustee3@ematdaan.demo` / `Trustee@123` | 2-of-3 approvals required when Live Results is OFF |

---

## 5-Minute Demo Script

1. **Landing (`/`)**: Inspect live stats (60 seeded roll entries, 30 pre-cast votes) and the 6-step *Journey of a Vote*.
2. **Register (`/register`)**: Expand *Demo credentials*, pick `EMD1000036` (Aadhaar last 4: `0036`), run simulated DigiLocker + fingerprint enrolment.
3. **Login (`/login`)**: Enter Voter ID, click **Send OTP**, copy code from the *Demo OTP (simulated SMS)* toast (try 3 wrong OTPs to test the 30-second security lockout), then complete simulated face scan.
4. **Vote (`/ballot` -> `/review`)**: Test **Privacy Screen** (blur + *Hold to Peek*) and **Read Aloud**, pick a candidate or NOTA, and click **Encrypt & cast vote** to watch RSA-OAEP 2048 encryption seal the ballot.
5. **Receipt & Re-vote (`/receipt`)**: Download the `.txt` receipt, then click **Change my vote** and vote again — the earlier block is marked `superseded` while the newest vote is `active`.
6. **Results (`/results`)**: View live bar + turnout donut charts (updates every 5s, excludes superseded ballots).
7. **Public Audit (`/audit`)**: Click **Verify inclusion** with your receipt hash, click **Re-verify now** to recompute every SHA-256 hash in the browser, and inspect any block drawer.
8. **Admin Tamper Test & Failover (`/admin/login` -> `/admin`)**:
   - In **Tamper Test**, tamper Block #1 -> return to `/audit` to see the red **"Chain broken at block #1"** banner -> return and click **Restore Ledger**.
   - In **Threat Monitor**, click **Simulate DDoS** to watch Node 1 turn red and automatic failover keep voting available.
9. **Architecture & Insights (`/architecture`, `/insights`, `/assisted`)**: Walk through the 6-layer architecture comparison, Estonia/Switzerland/Helios case studies, and the SMS voting simulator.

---

## Backend Architecture (Supabase)

```
+-------------------------------------------------------------------+
|  Browser (React + TypeScript + Web Crypto RSA-OAEP 2048 / SHA-256)|
|  - Encrypts ballot locally with elections.public_key              |
|  - Verifies SHA-256 chain independently on /audit                 |
+----------------------+-----------------------+--------------------+
                       | HTTPS + JWT           | Public Read (RLS)
                       v                       v
+----------------------------------+  +-----------------------------+
| Supabase Edge Functions (Deno)   |  | Postgres + RLS + Realtime   |
| - seed-demo / reset-demo         |  | - elections / candidates    |
| - register-voter                 |  | - ballot_blocks (append-only|
| - request-otp / verify-otp       |  |   via FOR UPDATE RPC)       |
| - cast-vote (HMAC pseudonym)     |  | - voters / otp_challenges   |
| - tally (server-side decryption) |  | - election_secrets (no RLS  |
| - simulate-attack                |  |   client policies)          |
+----------------------------------+  +-----------------------------+
```

### RLS Policy Summary (`supabase/migrations/001_schema_rls.sql`)

| Table / View | RLS | SELECT | INSERT / UPDATE / DELETE |
|--------------|-----|--------|--------------------------|
| `app_settings` | Enabled | Public (`true`) | Admin `UPDATE` only (`has_role(auth.uid(), 'admin')`) |
| `elections` | Enabled | Public (`true`) | Admin `INSERT` / `UPDATE` only |
| `candidates` | Enabled | Public (`true`) | Admin `INSERT` / `UPDATE`; `DELETE` only while `election.status = 'draft'` |
| `election_secrets` | Enabled | **Denied** (service role only) | **Denied** (service role only) |
| `user_roles` | Enabled | Own rows or Admin | Admin `INSERT` / `DELETE` only |
| `voters` | Enabled | Own row only (`user_id = auth.uid()`) | **Denied** for all client roles (Edge Functions + `get_masked_voter_roll` RPC) |
| `voter_roll_admin` (view) | `security_invoker` | Masked code + flags only | Read-only |
| `otp_challenges` | Enabled | **Denied** (service role only) | **Denied** (service role only) |
| `ballot_blocks` | Enabled | Public (`true`) for independent audit | **Denied** for all client roles (`append_ballot` RPC + immutability trigger) |
| `trustee_approvals` | Enabled | Admin & Trustee | Trustee `INSERT` own row only |
| `audit_logs` | Enabled | Admin only | Triggers / service role only |
| `security_events` | Enabled | Admin only | Service role only |
| `server_nodes` | Enabled | Admin only | Admin `UPDATE` only |
| `tamper_backups` | Enabled | **Denied** (SECURITY DEFINER only) | **Denied** |

### Seeding & Demo Accounts (Supabase Mode)

1. Run `supabase db push` (or execute `supabase/migrations/001_schema_rls.sql` in the SQL Editor).
2. Deploy Edge Functions (`seed-demo`, `register-voter`, `request-otp`, `verify-otp`, `cast-vote`, `tally`, `simulate-attack`, `reset-demo`).
3. Visit `/setup` and click **"Initialise demo data"**.

### Known Limitations

1. **Identity & ballot timing visibility:** At cast time (`cast-vote`), the Edge Function briefly sees the authenticated voter session and encrypted ballot together before deriving the HMAC pseudonym (no blind signatures or mix-net implemented).
2. **Single server-side decryption key:** The RSA-OAEP private key is stored in `election_secrets` rather than threshold-shared across independent trustee HSMs.
3. **Simulated identity channels:** OTP delivery, Aadhaar last-4 verification, DigiLocker document fetch, fingerprint enrolment, and face verification are simulated for academic demonstration.
4. **Pepper + roll linkage risk:** Anyone holding both the server-side `pepper` and the `voters` table could recompute voter pseudonyms.
5. **Endpoint trust:** Like all remote internet voting systems, malware on a voter's own device can still alter a choice prior to browser encryption.
