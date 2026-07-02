# Owner Search Across All Visible Columns Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the last-name-only starts-with search with a multi-column case-insensitive contains-search on the backend, and replace the button-triggered search form on the frontend with a live filter input.

**Architecture:** Two independent tasks — backend changes the JPQL query and renames the request param (`?lastName` → `?query`); frontend removes the `searchOwners` API call, adds a `filteredOwners` getter that filters the already-loaded list client-side, and replaces the form with a single text input.

**Tech Stack:** Java 21 / Spring Data JPA / JPQL (backend), Angular 16 / TypeScript (frontend).

## Global Constraints

- Do not add new dependencies (backend or frontend).
- API param rename: `?lastName` becomes `?query` — update all callers including tests.
- Matching: case-insensitive, contains semantics across firstName, lastName, address, city, telephone, and pet names.
- Empty `query` param returns all owners.
- Line length ≤ 120 chars (backend Java).
- All existing tests must pass after each task.

---

### Task 1: Backend — multi-column `searchByQuery` + rename request param

**Files:**
- Modify: `petclinic-backend/src/main/java/victor/training/petclinic/repository/OwnerRepository.java`
- Modify: `petclinic-backend/src/main/java/victor/training/petclinic/rest/OwnerRestController.java`
- Test: `petclinic-backend/src/test/java/victor/training/petclinic/rest/OwnerTest.java`

**Interfaces:**
- Produces: `OwnerRepository.searchByQuery(String q)` — `q` must already be lowercased by the caller.
- Produces: `GET /api/owners?query=<term>` — replaces `?lastName=<term>`.

- [ ] **Step 1: Update the three search-related tests in `OwnerTest` to use `?query` and adds contains + pet-name coverage**

In `petclinic-backend/src/test/java/victor/training/petclinic/rest/OwnerTest.java`, replace the three methods `getAll`, `getAllWithAddressFilter`, `getAllWithNameFilter_notFound` with:

```java
@Test
void search_returnsAll_whenQueryIsBlank() throws Exception {
    List<OwnerDto> owners = search("/api/owners");

    assertThat(owners)
        .extracting(OwnerDto::getId, OwnerDto::getFirstName, OwnerDto::getLastName)
        .contains(Assertions.tuple(ownerId, "George", "Franklin"));
}

@Test
void search_byLastName_containsCaseInsensitive() throws Exception {
    Owner owner2 = TestData.anOwner();
    owner2.setLastName("JavaBeans");
    ownerRepository.save(owner2);

    List<OwnerDto> owners = search("/api/owners?query=javab");

    assertThat(owners)
        .extracting(OwnerDto::getLastName)
        .contains("JavaBeans");
}

@Test
void search_byPetName() throws Exception {
    // owner from @BeforeEach already has pet "Rosy"
    List<OwnerDto> owners = search("/api/owners?query=rosy");

    assertThat(owners)
        .extracting(OwnerDto::getId)
        .contains(ownerId);
}

@Test
void search_notFound() throws Exception {
    List<OwnerDto> results = search("/api/owners?query=NonExistentXyz");

    assertThat(results).isEmpty();
}
```

- [ ] **Step 2: Run tests to verify they fail**

```bash
cd petclinic-backend
mvn test -Dtest=OwnerTest -q 2>&1 | grep -E "Tests run:|FAIL|ERROR" | tail -5
```

Expected: failures on `search_byLastName_containsCaseInsensitive`, `search_byPetName`, `search_notFound` (param `query` not recognised yet — either 400 or no filtering).

- [ ] **Step 3: Replace `findByLastNameStartingWith` with `searchByQuery` in `OwnerRepository`**

Replace the entire file content of `petclinic-backend/src/main/java/victor/training/petclinic/repository/OwnerRepository.java`:

```java
package victor.training.petclinic.repository;

import java.util.List;
import java.util.Optional;

import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.Repository;
import victor.training.petclinic.model.Owner;

public interface OwnerRepository extends Repository<Owner, Integer> {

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
    List<Owner> searchByQuery(String q);

    Optional<Owner> findById(int id);

    @Query("SELECT o FROM Owner o LEFT JOIN FETCH o.pets WHERE o.id = :id")
    Optional<Owner> findByIdFetchingPets(int id);

    Owner save(Owner owner);

    void delete(Owner owner);

    long count();

}
```

- [ ] **Step 4: Update `listOwners` in `OwnerRestController` to use `?query` and call `searchByQuery`**

In `petclinic-backend/src/main/java/victor/training/petclinic/rest/OwnerRestController.java`, replace the `listOwners` method:

```java
@Operation(operationId = "listOwners", summary = "List owners")
@GetMapping(produces = "application/json")
public List<OwnerDto> listOwners(@RequestParam(name = "query", defaultValue = "") String query) {
    List<Owner> owners = ownerRepository.searchByQuery(query.toLowerCase());
    return ownerMapper.toOwnerDtoCollection(owners);
}
```

- [ ] **Step 5: Run tests to verify they pass**

```bash
cd petclinic-backend
mvn test -Dtest=OwnerTest -q 2>&1 | grep -E "Tests run:|BUILD" | tail -3
```

Expected:
```
[INFO] Tests run: X, Failures: 0, Errors: 0, Skipped: 0
[INFO] BUILD SUCCESS
```

- [ ] **Step 6: Run the full backend suite to check for regressions**

```bash
cd petclinic-backend
mvn test -q 2>&1 | grep -E "Tests run:|BUILD|FAILED" | tail -5
```

Expected: `BUILD SUCCESS`, 0 failures (the perf test may skip if the latency proxy isn't running — that is pre-existing and expected).

- [ ] **Step 7: Commit**

```bash
git add petclinic-backend/src/main/java/victor/training/petclinic/repository/OwnerRepository.java \
        petclinic-backend/src/main/java/victor/training/petclinic/rest/OwnerRestController.java \
        petclinic-backend/src/test/java/victor/training/petclinic/rest/OwnerTest.java
git commit -m "feat: multi-column contains search on GET /api/owners?query=

Replaces ?lastName starts-with with ?query case-insensitive contains
across firstName, lastName, address, city, telephone, and pet names.

Co-authored-by: Copilot <223556219+Copilot@users.noreply.github.com>"
```

---

### Task 2: Frontend — live filter input replaces search form

**Files:**
- Modify: `petclinic-frontend/src/app/owners/owner-list/owner-list.component.ts`
- Modify: `petclinic-frontend/src/app/owners/owner-list/owner-list.component.html`
- Modify: `petclinic-frontend/src/app/owners/owner.service.ts`
- Test: `petclinic-frontend/src/app/owners/owner-list/owner-list.component.spec.ts`

**Interfaces:**
- Consumes: `OwnerService.getOwners()` — unchanged, returns `Observable<Owner[]>`.
- `Owner` type (from `owner.ts`): `{ id, firstName, lastName, address, city, telephone, pets: Array<{ name: string }> }`.

- [ ] **Step 1: Rewrite `owner-list.component.spec.ts` to test the `filteredOwners` getter**

Replace the content of `petclinic-frontend/src/app/owners/owner-list/owner-list.component.spec.ts` with:

```typescript
/* tslint:disable:no-unused-variable */

import { ComponentFixture, TestBed, waitForAsync } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { DebugElement, NO_ERRORS_SCHEMA } from '@angular/core';

import { OwnerListComponent } from './owner-list.component';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { OwnerService } from '../owner.service';
import { Owner } from '../owner';
import { Observable, of } from 'rxjs';
import { RouterTestingModule } from '@angular/router/testing';
import { CommonModule } from '@angular/common';
import { PartsModule } from '../../parts/parts.module';
import { ActivatedRouteStub } from '../../testing/router-stubs';
import { OwnerDetailComponent } from '../owner-detail/owner-detail.component';
import { OwnersModule } from '../owners.module';
import { DummyComponent } from '../../testing/dummy.component';
import { OwnerAddComponent } from '../owner-add/owner-add.component';
import { OwnerEditComponent } from '../owner-edit/owner-edit.component';
import Spy = jasmine.Spy;

class OwnerServiceStub {
  getOwners(): Observable<Owner[]> {
    return of();
  }
}

describe('OwnerListComponent', () => {
  let component: OwnerListComponent;
  let fixture: ComponentFixture<OwnerListComponent>;
  let ownerService: OwnerServiceStub;
  let getOwnersSpy: Spy;
  let de: DebugElement;
  let el: HTMLElement;

  const george: Owner = {
    id: 1,
    firstName: 'George',
    lastName: 'Franklin',
    address: '110 W. Liberty St.',
    city: 'Madison',
    telephone: '6085551023',
    pets: [{ id: 10, name: 'Rosy', birthDate: '2020-01-01', type: { id: 1, name: 'cat' }, visits: [] }]
  };

  const betty: Owner = {
    id: 2,
    firstName: 'Betty',
    lastName: 'Davis',
    address: '638 Cardinal Ave.',
    city: 'Sun Prairie',
    telephone: '6085551749',
    pets: []
  };

  beforeEach(waitForAsync(() => {
    TestBed.configureTestingModule({
      declarations: [DummyComponent],
      schemas: [NO_ERRORS_SCHEMA],
      imports: [CommonModule, FormsModule, PartsModule, OwnersModule,
        RouterTestingModule.withRoutes([
          { path: 'owners', component: OwnerListComponent },
          { path: 'owners/add', component: OwnerAddComponent },
          { path: 'owners/:id', component: OwnerDetailComponent },
          { path: 'owners/:id/edit', component: OwnerEditComponent }
        ])],
      providers: [
        { provide: OwnerService, useClass: OwnerServiceStub },
        { provide: ActivatedRoute, useClass: ActivatedRouteStub }
      ]
    }).compileComponents();
  }));

  beforeEach(() => {
    fixture = TestBed.createComponent(OwnerListComponent);
    component = fixture.componentInstance;
    ownerService = fixture.debugElement.injector.get(OwnerService);
    getOwnersSpy = spyOn(ownerService, 'getOwners').and.returnValue(of([george, betty]));
    fixture.detectChanges();
  });

  it('should create OwnerListComponent', () => {
    expect(component).toBeTruthy();
  });

  it('should call getOwners on init', () => {
    expect(getOwnersSpy.calls.any()).toBe(true, 'getOwners called');
  });

  it('should show full name after getOwners resolves', waitForAsync(() => {
    fixture.whenStable().then(() => {
      fixture.detectChanges();
      de = fixture.debugElement.query(By.css('.ownerFullName'));
      el = de.nativeElement;
      expect(el.innerText).toContain('George Franklin');
    });
  }));

  describe('filteredOwners', () => {
    beforeEach(() => {
      component.owners = [george, betty];
    });

    it('returns all owners when query is empty', () => {
      component.query = '';
      expect(component.filteredOwners.length).toBe(2);
    });

    it('filters by firstName (case-insensitive, contains)', () => {
      component.query = 'geo';
      expect(component.filteredOwners).toEqual([george]);
    });

    it('filters by lastName (case-insensitive, contains)', () => {
      component.query = 'FRANKL';
      expect(component.filteredOwners).toEqual([george]);
    });

    it('filters by address', () => {
      component.query = 'cardinal';
      expect(component.filteredOwners).toEqual([betty]);
    });

    it('filters by city', () => {
      component.query = 'madison';
      expect(component.filteredOwners).toEqual([george]);
    });

    it('filters by telephone', () => {
      component.query = '1749';
      expect(component.filteredOwners).toEqual([betty]);
    });

    it('filters by pet name', () => {
      component.query = 'rosy';
      expect(component.filteredOwners).toEqual([george]);
    });

    it('returns empty array when nothing matches', () => {
      component.query = 'xyznonexistent';
      expect(component.filteredOwners).toEqual([]);
    });
  });
});
```

- [ ] **Step 2: Run tests to verify they fail**

```bash
cd petclinic-frontend
npm test -- --include='**/owner-list/**' --watch=false 2>&1 | grep -E "FAILED|ERROR|filteredOwners" | head -10
```

Expected: multiple failures — `filteredOwners` does not exist yet, `searchByLastName` tests gone.

- [ ] **Step 3: Rewrite `owner-list.component.ts`**

Replace the entire file content of `petclinic-frontend/src/app/owners/owner-list/owner-list.component.ts`:

```typescript
import { Component, OnInit } from '@angular/core';
import { OwnerService } from '../owner.service';
import { Owner } from '../owner';
import { Router } from '@angular/router';
import { finalize } from 'rxjs/operators';

@Component({
  selector: 'app-owner-list',
  templateUrl: './owner-list.component.html',
  styleUrls: ['./owner-list.component.css']
})
export class OwnerListComponent implements OnInit {
  errorMessage: string;
  query = '';
  owners: Owner[];
  isOwnersDataReceived = false;

  constructor(private router: Router, private ownerService: OwnerService) {}

  ngOnInit() {
    this.ownerService.getOwners().pipe(
      finalize(() => { this.isOwnersDataReceived = true; })
    ).subscribe(
      owners => this.owners = owners,
      error => this.errorMessage = error as any
    );
  }

  get filteredOwners(): Owner[] {
    const q = this.query.toLowerCase();
    if (!q) return this.owners ?? [];
    return (this.owners ?? []).filter(o =>
      [o.firstName, o.lastName, o.address, o.city, o.telephone,
       ...(o.pets ?? []).map(p => p.name)]
        .some(v => v?.toLowerCase().includes(q))
    );
  }

  onSelect(owner: Owner) {
    this.router.navigate(['/owners', owner.id]);
  }

  addOwner() {
    this.router.navigate(['/owners/add']);
  }
}
```

- [ ] **Step 4: Rewrite `owner-list.component.html`**

Replace the entire file content of `petclinic-frontend/src/app/owners/owner-list/owner-list.component.html`:

```html
<div class="container-fluid">
  <div class="container xd-container">
    <h2>Owners</h2>

    <div class="form-group">
      <input class="form-control" placeholder="Search owners..." [(ngModel)]="query" />
    </div>

    <div *ngIf="isOwnersDataReceived && filteredOwners.length === 0">
      No owners matching "{{ query }}"
    </div>
    <div class="table-responsive" id="ownersTable" *ngIf="filteredOwners.length > 0">
      <table class="table table-striped">
        <thead>
          <tr>
            <th>Name</th>
            <th>Address</th>
            <th>City</th>
            <th>Telephone</th>
            <th>Pets</th>
          </tr>
        </thead>
        <tbody>
          <tr *ngFor="let owner of filteredOwners">
            <td class="ownerFullName">
              <a routerLink="/owners/{{owner.id}}" routerLinkActive="active"
                 (click)="onSelect(owner)">{{ owner.firstName }} {{ owner.lastName }}</a>
            </td>
            <td>{{ owner.address }}</td>
            <td>{{ owner.city }}</td>
            <td>{{ owner.telephone }}</td>
            <td>
              <tr *ngFor="let pet of owner.pets">{{ pet.name }}</tr>
            </td>
          </tr>
        </tbody>
      </table>
      <div>
        <button *ngIf="isOwnersDataReceived" class="btn btn-default" (click)="addOwner()">Add Owner</button>
      </div>
    </div>
  </div>
</div>
```

- [ ] **Step 5: Remove `searchOwners` from `owner.service.ts`**

In `petclinic-frontend/src/app/owners/owner.service.ts`, delete the `searchOwners` method (lines 53–61 in the current file):

```typescript
// DELETE this entire method:
searchOwners(lastName: string): Observable<Owner[]> {
  let url = this.entityUrl;
  if (lastName !== undefined) {
    url += '?lastName=' + lastName;
  }
  return this.http
    .get<Owner[]>(url)
    .pipe(catchError(this.handlerError('searchOwners', [])));
}
```

The remaining service file should contain only: `getOwners`, `getOwnerById`, `addOwner`, `updateOwner`, `deleteOwner`.

- [ ] **Step 6: Run tests to verify they pass**

```bash
cd petclinic-frontend
npm test -- --watch=false 2>&1 | grep -E "FAILED|SUCCESS|Executed" | tail -5
```

Expected: all specs pass, 0 failures.

- [ ] **Step 7: Commit**

```bash
git add petclinic-frontend/src/app/owners/owner-list/owner-list.component.ts \
        petclinic-frontend/src/app/owners/owner-list/owner-list.component.html \
        petclinic-frontend/src/app/owners/owner.service.ts \
        petclinic-frontend/src/app/owners/owner-list/owner-list.component.spec.ts
git commit -m "feat: live owner filter across all visible columns

Replaces the lastName search form with a text input that instantly
filters the loaded owner list across firstName, lastName, address,
city, telephone, and pet names (case-insensitive, contains).

Co-authored-by: Copilot <223556219+Copilot@users.noreply.github.com>"
```
