-- Ejecuta esto una sola vez en Supabase → SQL Editor.
-- Se puede volver a ejecutar sin perder datos.

create table if not exists public.registros (
  usuario    uuid        not null default auth.uid() references auth.users (id) on delete cascade,
  id         text        not null,
  tipo       text        not null,
  datos      jsonb       not null default '{}'::jsonb,
  modificado bigint      not null,               -- hora del dispositivo, en milisegundos
  borrado    boolean     not null default false,
  servidor   timestamptz not null default now(), -- hora de llegada, la pone el servidor
  primary key (usuario, id)
);

create index if not exists registros_servidor on public.registros (usuario, servidor);

-- Cada persona solo ve y modifica sus propias filas.
alter table public.registros enable row level security;

drop policy if exists "solo lo mio" on public.registros;
create policy "solo lo mio" on public.registros
  for all to authenticated
  using ((select auth.uid()) = usuario)
  with check ((select auth.uid()) = usuario);

revoke all on public.registros from anon;
grant select, insert, update on public.registros to authenticated;

-- Si llega un cambio más antiguo que el guardado, se ignora.
create or replace function public.registros_al_guardar()
returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and new.modificado < old.modificado then
    return null;
  end if;
  new.servidor := clock_timestamp();
  return new;
end $$;

drop trigger if exists registros_al_guardar on public.registros;
create trigger registros_al_guardar
  before insert or update on public.registros
  for each row execute function public.registros_al_guardar();
