export type SearchQueryValidation =
  | {
      success: true;
      query: string;
    }
  | {
      success: false;
      error: string;
    };

export function validateSearchQuery(
  params: URLSearchParams
): SearchQueryValidation {

  const values = params.getAll("q");

  if (values.length !== 1) {
    return {
      success: false,
      error: "Provide exactly one product search query."
    };
  }

  const rawQuery = values[0];

  if (rawQuery.length > 300) {
    return {
      success: false,
      error: "Search query is too long."
    };
  }

  if (/[\u0000-\u001F\u007F-\u009F]/.test(rawQuery)) {
    return {
      success: false,
      error: "Search query contains invalid characters."
    };
  }

  const query = rawQuery.trim().replace(/\s+/g, " ");

  if (query.length < 2 || query.length > 150) {
    return {
      success: false,
      error: "Enter a product name between 2 and 150 characters."
    };
  }

  return {
    success: true,
    query
  };
}
