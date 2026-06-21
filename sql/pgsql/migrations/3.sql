alter table epube_users add column last_auth_attempt bigint default null;
create index epube_users_last_auth_attempt on epube_users(last_auth_attempt);
