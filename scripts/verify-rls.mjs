/**
 * End-to-end two-account + outsider + admin verification script for elocal.
 *
 * Usage:
 *   node --env-file=.env.local scripts/verify-rls.mjs
 *
 * Requires in .env.local:
 *   NEXT_PUBLIC_SUPABASE_URL
 *   NEXT_PUBLIC_SUPABASE_ANON_KEY
 *   SUPABASE_SERVICE_ROLE_KEY
 */
import assert from "node:assert/strict";
import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!url || !anonKey || !serviceKey) {
  console.error(
    "Missing NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY, or SUPABASE_SERVICE_ROLE_KEY."
  );
  process.exit(1);
}

const adminClient = createClient(url, serviceKey, {
  auth: { persistSession: false },
});

function makeUserClient() {
  return createClient(url, anonKey, { auth: { persistSession: false } });
}

async function createTempUser(label) {
  const email = `elocal-test-${label}-${Date.now()}-${Math.floor(Math.random() * 1e5)}@example.com`;
  const password = `TestPass!${Math.floor(Math.random() * 1e9)}`;
  const { data, error } = await adminClient.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { display_name: `Test ${label}` },
  });
  if (error) throw error;
  const client = makeUserClient();
  const { error: signInErr } = await client.auth.signInWithPassword({
    email,
    password,
  });
  if (signInErr) throw signInErr;
  return { id: data.user.id, email, client };
}

const createdIds = [];

async function run() {
  // Stage 1: Login & auto-profile trigger
  const traveller = await createTempUser("Traveller");
  const local = await createTempUser("Local");
  const outsider = await createTempUser("Outsider");
  const admin = await createTempUser("Admin");
  createdIds.push(traveller.id, local.id, outsider.id, admin.id);

  await adminClient.from("admin_users").insert({ user_id: admin.id });

  const { data: localProfileRow, error: lpFetchErr } = await local.client
    .from("profiles")
    .select("*")
    .eq("id", local.id)
    .single();
  assert.ifError(lpFetchErr);
  assert.equal(localProfileRow.is_verified, false, "New user must be unverified");
  console.log("PASS Stage 1: Login + auto-profile trigger");

  // Stage 2: Profiles + anti-self-verification + rating spoofing guard
  const { error: editErr } = await local.client
    .from("profiles")
    .update({ bio: "Local food guide", languages: ["English"] })
    .eq("id", local.id);
  assert.ifError(editErr);

  const { error: selfVerifyErr } = await local.client
    .from("profiles")
    .update({ is_verified: true })
    .eq("id", local.id);
  assert.ok(selfVerifyErr, "Self-verification UPDATE must be rejected");

  const { error: listingErr } = await local.client
    .from("local_profiles")
    .insert({
      user_id: local.id,
      city: "Kyoto",
      country: "Japan",
      headline: "Street food tour",
      hourly_rate_cents: 4000,
      currency: "USD",
      specialties: ["Food & Drink"],
      is_active: true,
    });
  assert.ifError(listingErr);

  const { error: spoofRatingErr } = await local.client
    .from("local_profiles")
    .update({ rating_avg: 5, review_count: 99 })
    .eq("user_id", local.id);
  assert.ok(spoofRatingErr, "Spoofing rating_avg/review_count must be rejected");
  console.log("PASS Stage 2: Profiles + self-verify & rating spoof blocked");

  // Stage 3: Search (active visible, inactive hidden)
  const { data: searchHits } = await traveller.client
    .from("local_profiles")
    .select("user_id")
    .eq("city_slug", "kyoto")
    .eq("is_active", true);
  assert.ok(searchHits?.some((r) => r.user_id === local.id));
  console.log("PASS Stage 3: Search returns active local");

  // Stage 4: Booking + server price + transition guards + RLS isolation
  const start = new Date(Date.now() + 24 * 3600 * 1000).toISOString();
  const end = new Date(Date.now() + 26 * 3600 * 1000).toISOString();
  const { data: booking, error: bookErr } = await traveller.client
    .from("bookings")
    .insert({
      traveller_id: traveller.id,
      local_id: local.id,
      start_at: start,
      end_at: end,
      party_size: 2,
      total_price_cents: 1, // attempt spoof -> trigger must override to 8000
    })
    .select("*")
    .single();
  assert.ifError(bookErr);
  assert.equal(booking.total_price_cents, 8000, "Trigger must compute price");
  assert.equal(booking.status, "pending");

  const { error: badConfirmErr } = await traveller.client
    .from("bookings")
    .update({ status: "confirmed" })
    .eq("id", booking.id);
  assert.ok(badConfirmErr, "Traveller must not confirm their own booking");

  const { data: outsiderBookings } = await outsider.client
    .from("bookings")
    .select("*")
    .eq("id", booking.id);
  assert.equal(outsiderBookings?.length ?? 0, 0, "Outsider must see 0 bookings");

  const { error: acceptErr } = await local.client
    .from("bookings")
    .update({ status: "confirmed" })
    .eq("id", booking.id);
  assert.ifError(acceptErr);
  console.log("PASS Stage 4: Booking price, transitions & RLS isolation");

  // Stage 5: Chat + non-participant isolation
  const { data: convId, error: convErr } = await traveller.client.rpc(
    "get_or_create_conversation",
    { p_other_user_id: local.id, p_booking_id: booking.id }
  );
  assert.ifError(convErr);

  const { data: msg, error: sendErr } = await traveller.client
    .from("messages")
    .insert({
      conversation_id: convId,
      sender_id: traveller.id,
      body: "Excited for the tour!",
    })
    .select("*")
    .single();
  assert.ifError(sendErr);

  const { data: outsiderMsgs } = await outsider.client
    .from("messages")
    .select("*")
    .eq("conversation_id", convId);
  assert.equal(outsiderMsgs?.length ?? 0, 0, "Outsider must see 0 messages");

  const { error: outsiderInsertErr } = await outsider.client
    .from("messages")
    .insert({
      conversation_id: convId,
      sender_id: outsider.id,
      body: "Intruder!",
    });
  assert.ok(outsiderInsertErr, "Outsider must not post into private chat");

  const { error: readErr } = await local.client
    .from("messages")
    .update({ read_at: new Date().toISOString() })
    .eq("id", msg.id);
  assert.ifError(readErr);
  console.log("PASS Stage 5: Chat messaging, read receipt & RLS isolation");

  // Stage 6: Reviews (blocked before completed, updates aggregates after)
  const { error: earlyRevErr } = await traveller.client
    .from("reviews")
    .insert({
      booking_id: booking.id,
      reviewer_id: traveller.id,
      reviewee_id: local.id,
      rating: 5,
      comment: "Too early!",
    });
  assert.ok(earlyRevErr, "Review must fail before booking is completed");

  const { error: completeErr } = await local.client
    .from("bookings")
    .update({ status: "completed" })
    .eq("id", booking.id);
  assert.ifError(completeErr);

  const { error: revErr } = await traveller.client.from("reviews").insert({
    booking_id: booking.id,
    reviewer_id: traveller.id,
    reviewee_id: local.id,
    rating: 5,
    comment: "Unforgettable food walk!",
  });
  assert.ifError(revErr);

  const { data: updatedLocal } = await traveller.client
    .from("local_profiles")
    .select("rating_avg, review_count")
    .eq("user_id", local.id)
    .single();
  assert.equal(Number(updatedLocal.rating_avg), 5);
  assert.equal(updatedLocal.review_count, 1);
  console.log("PASS Stage 6: Reviews gated by completion + aggregate trigger");

  // Stage 7: Admin verification
  const { error: preApprovedErr } = await local.client
    .from("verification_requests")
    .insert({ user_id: local.id, status: "approved" });
  assert.ok(preApprovedErr, "Users must not insert approved requests");

  const { data: reqRow, error: reqErr } = await local.client
    .from("verification_requests")
    .insert({ user_id: local.id, note: "Lived in Kyoto 8 years" })
    .select("*")
    .single();
  assert.ifError(reqErr);

  const { error: nonAdminApproveErr } = await local.client.rpc(
    "review_verification_request",
    { p_request_id: reqRow.id, p_decision: "approved" }
  );
  assert.ok(nonAdminApproveErr, "Non-admin must not approve requests");

  const { error: adminApproveErr } = await admin.client.rpc(
    "review_verification_request",
    {
      p_request_id: reqRow.id,
      p_decision: "approved",
      p_review_note: "Verified!",
    }
  );
  assert.ifError(adminApproveErr);

  const { data: verifiedLocal } = await traveller.client
    .from("profiles")
    .select("is_verified")
    .eq("id", local.id)
    .single();
  assert.equal(verifiedLocal.is_verified, true, "Admin approval sets badge");
  console.log("PASS Stage 7: Admin verification & non-admin block");

  console.log("\nALL 7 STAGES PASSED!");
}

run()
  .catch((err) => {
    console.error("FAIL:", err);
    process.exitCode = 1;
  })
  .finally(async () => {
    for (const id of createdIds) {
      await adminClient.auth.admin.deleteUser(id).catch(() => {});
    }
  });
