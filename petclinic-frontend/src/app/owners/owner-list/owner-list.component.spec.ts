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
    pets: [{ id: 10, name: 'Rosy', birthDate: '2020-01-01', type: { id: 1, name: 'cat' }, visits: [] } as any]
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
