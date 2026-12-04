import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';

interface AdminDestination {
  title: string;
  description: string;
  route: string;
  label: string;
}

@Component({
  selector: 'app-admin-page',
  standalone: true,
  imports: [RouterLink],
  templateUrl: './admin-page.html',
  styleUrl: './admin-page.css',
})
export class AdminPage {
  readonly destinations: AdminDestination[] = [
    {
      title: 'Customer enquiries',
      description: 'Review custom requirements, customer details and uploaded reference images.',
      route: '/admin/requirements',
      label: 'View enquiries',
    },
    {
      title: 'Website analytics',
      description: 'See consented visits, page views and visitor activity.',
      route: '/admin/analytics',
      label: 'View analytics',
    },
    {
      title: 'Updates & festivals',
      description: 'Review recent admin updates and upcoming festival dates.',
      route: '/admin/updates',
      label: 'View updates',
    },
    {
      title: 'Product catalogue',
      description: 'Manage products, images, inventory and bulk updates.',
      route: '/admin/products',
      label: 'Manage products',
    },
    {
      title: 'Offers & sales',
      description: 'Create promotions, schedule offers and manage festival sales.',
      route: '/admin/offers',
      label: 'Manage offers',
    },
  ];
}
