<?php

/**
 * Marker interface for handlers that require an authenticated session.
 * Handlers that do NOT implement this interface will be accessible
 * without authentication (public endpoints).
 */
interface AuthRequired
{
}
