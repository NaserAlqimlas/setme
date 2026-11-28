-- Organizers can add new players, but only as plus ones (Add plus ones on Players). Adding core members and
-- deleting players stay with the super. Needs plus_ones.sql first. Safe to run more than once.
drop policy if exists players_insert on public.players;
create policy players_insert on public.players for insert to authenticated
  with check (public.my_role() = 'super' or (public.my_role() = 'organizer' and plus_one is true));
