const {
  canUseSupabaseAdminClient,
  getSupabaseAdminClient,
  getSupabaseConfigStatus,
} = require('../supabase');

const getSupabaseClientOrRespond = (res, resource) => {
  if (canUseSupabaseAdminClient()) {
    return getSupabaseAdminClient();
  }

  const { issues } = getSupabaseConfigStatus();
  const details = issues.filter((issue) => issue !== 'SUPABASE_ANON_KEY is missing');
  res.status(503).json({
    error: `${resource} is unavailable because its Supabase data source is not configured`,
    details,
  });
  return null;
};

const respondSupabaseError = (res, resource, operation, error) => {
  console.error(`[${resource}] Supabase ${operation} failed:`, {
    code: error?.code,
    message: error?.message,
  });
  return res.status(503).json({
    error: `Unable to ${operation} ${resource.toLowerCase()} from Supabase`,
    details: {
      code: error?.code || 'SUPABASE_REQUEST_FAILED',
      message: String(error?.message || 'Unknown Supabase error').slice(0, 240),
    },
  });
};

module.exports = { getSupabaseClientOrRespond, respondSupabaseError };
