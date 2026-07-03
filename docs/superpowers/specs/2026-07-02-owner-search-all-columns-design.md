# Design: Owner Search Across All Visible Columns

**Date**: 2026-07-02

---

## Problem

The current `GET /api/owners` endpoint only filters by `lastName` using a starts-with query. The frontend search form passes that param. Both the semantics (starts-with, last name only) and the UX (explicit button, one field) fall short of what a user expects from a modern search: type anything, see matches instantly.

---

## Requirements

- Filtering works across every visible column: first name, last name, address, city, telephone, and pet names.
- Matching is case-insensitive and uses "contains" semantics.
- The frontend filters the already-loaded list as the user types — no extra API calls per keystroke.
- The backend API also exposes the multi-column search so other clients can use it correctly.

---

## Backend Changes

### `OwnerRepository`

Replace `findByLastNameStartingWith(String lastName)` with:

```java
@Query("""
  SELECT DISTINCT o FROM Owner o
  LEFT JOIN FETCH o.pets p LEFT JOIN FETCH p.visits
  WHERE LOWER(o.firstName)  LIKE %:q%
     OR LOWER(o.lastName)   LIKE %:q%
     OR LOWER(o.address)    LIKE %:q%
     OR LOWER(o.city)       LIKE %:q%
     OR LOWER(o.telephone)  LIKE %:q%
     OR EXISTS (SELECT 1 FROM Pet pp WHERE pp.owner = o AND LOWER(pp.name) LIKE %:q%)
  """)
List<Owner> searchByQuery(@Param("q") String query);
```

The caller passes `query.toLowerCase()` so the bind value is already lowercased. When `query` is blank, `LIKE %%` matches all rows — no special-case branch needed.

### `OwnerRestController`

Change the `listOwners` method:

```java
@GetMapping(produces = "application/json")
public List<OwnerDto> listOwners(
        @RequestParam(name = "query", defaultValue = "") String query) {
    return ownerMapper.toOwnerDtoCollection(
        ownerRepository.searchByQuery(query.toLowerCase()));
}
```

The `?lastName` request param is **removed**. This is a breaking change to the API; callers using `?lastName` must switch to `?query`.

### `OwnerTest` (backend integration test)

Update all `?lastName=…` references to `?query=…`. The test logic is otherwise unchanged.

---

## Frontend Changes

### `owner.service.ts`

Remove the `searchOwners(lastName)` method — it is no longer called.

### `owner-list.component.ts`

- Remove: `lastName`, `listOfOwnersWithLastName`, `searchByLastName()`
- Add: `query = ''` (bound to the search input)
- Add a `get filteredOwners()` getter that filters the in-memory list:

```typescript
get filteredOwners(): Owner[] {
  const q = this.query.toLowerCase();
  if (!q) return this.owners ?? [];
  return (this.owners ?? []).filter(o =>
    [o.firstName, o.lastName, o.address, o.city, o.telephone,
     ...(o.pets ?? []).map(p => p.name)]
      .some(v => v?.toLowerCase().includes(q))
  );
}
```

`ngOnInit` is unchanged — it still calls `getOwners()` to load all owners once.

### `owner-list.component.html`

Replace the `<form>` block (Last name label + input + Find Owner button) with:

```html
<input class="form-control" placeholder="Search owners..." [(ngModel)]="query" />
```

Change the table `*ngFor` from `let owner of owners` to `let owner of filteredOwners`.

Update the empty-state message:

```html
<div *ngIf="isOwnersDataReceived && filteredOwners.length === 0">
  No owners matching "{{ query }}"
</div>
```

### `owner-list.component.spec.ts`

Remove tests for `searchByLastName` and `searchOwners` spy. Add tests for the `filteredOwners` getter:

- returns all owners when `query` is `''`
- filters by first name (contains, case-insensitive)
- filters by last name
- filters by address
- filters by city
- filters by telephone
- filters by pet name
- returns empty array when nothing matches

---

## Out of Scope

- Debounced API calls per keystroke (frontend filters already-loaded data).
- Pagination (not in current implementation).
- Highlighting matched text in results.

---

## Success Criteria

- `GET /api/owners?query=mad` returns owners with "Madison" as city.
- `GET /api/owners?query=rex` returns owners whose pet is named "Rex".
- `GET /api/owners` (no param) returns all owners.
- Typing in the search box instantly filters the table (no button press needed).
- All backend and frontend tests pass.
