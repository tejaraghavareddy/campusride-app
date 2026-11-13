import { Navigate, Route, Routes } from "react-router-dom";

import { AppShell } from "@/components/layout/app-shell";
import { DataGate } from "@/components/shared/data-gate";
import { RequireRole, RedirectIfSignedIn } from "@/data/auth-gate";
import { CampusRideProvider } from "@/data/store";
import NotFound from "@/pages/NotFound";
import AdminDashboard from "@/pages/admin/Dashboard";
import AdminDrivers from "@/pages/admin/Drivers";
import AdminMonitoring from "@/pages/admin/Monitoring";
import AdminRoutes from "@/pages/admin/Routes";
import AdminStops from "@/pages/admin/Stops";
import AdminStudents from "@/pages/admin/Students";
import AdminVehicles from "@/pages/admin/Vehicles";
import DriverDashboard from "@/pages/driver/Dashboard";
import DriverRoute from "@/pages/driver/MyRoute";
import DriverTripControl from "@/pages/driver/TripControl";
import DriverTripHistory from "@/pages/driver/TripHistory";
import DriverVehicle from "@/pages/driver/Vehicle";
import ForgotPassword from "@/pages/public/ForgotPassword";
import Landing from "@/pages/public/Landing";
import Login from "@/pages/public/Login";
import Register from "@/pages/public/Register";
import Onboarding from "@/pages/Onboarding";
import StudentDashboard from "@/pages/student/Dashboard";
import StudentLiveTracking from "@/pages/student/LiveTracking";
import StudentMyRoute from "@/pages/student/MyRoute";
import StudentNotifications from "@/pages/student/Notifications";
import StudentPickupPoint from "@/pages/student/PickupPoint";
import StudentProfile from "@/pages/student/Profile";
import StudentTripStatus from "@/pages/student/TripStatus";
import type { Role } from "@/data/types";

/**
 * Authenticated, role-checked layout.
 *
 * Auth runs before the data provider mounts, so `overview.snapshot` is only
 * subscribed once there is a session and the server can scope its response.
 */
function RoleLayout({ role }: { role: Role }) {
  return (
    <RequireRole role={role}>
      <CampusRideProvider>
        <DataGate role={role}>
          <AppShell role={role} />
        </DataGate>
      </CampusRideProvider>
    </RequireRole>
  );
}

export default function App() {
  return (
    <Routes>
      <Route
        path="/"
        element={
          // The marketing page reads the public showcase snapshot from the data layer.
          <CampusRideProvider>
            <Landing />
          </CampusRideProvider>
        }
      />
      <Route
        path="/login"
        element={
          <RedirectIfSignedIn>
            <Login />
          </RedirectIfSignedIn>
        }
      />
      <Route path="/register" element={<Register />} />
      <Route path="/onboarding" element={<Onboarding />} />
      <Route path="/forgot-password" element={<ForgotPassword />} />

      <Route path="/student" element={<RoleLayout role="student" />}>
        <Route index element={<StudentDashboard />} />
        <Route path="tracking" element={<StudentLiveTracking />} />
        <Route path="route" element={<StudentMyRoute />} />
        <Route path="pickup" element={<StudentPickupPoint />} />
        <Route path="trip" element={<StudentTripStatus />} />
        <Route path="notifications" element={<StudentNotifications />} />
        <Route path="profile" element={<StudentProfile />} />
      </Route>

      <Route path="/driver" element={<RoleLayout role="driver" />}>
        <Route index element={<DriverDashboard />} />
        <Route path="vehicle" element={<DriverVehicle />} />
        <Route path="route" element={<DriverRoute />} />
        <Route path="trip" element={<DriverTripControl />} />
        <Route path="history" element={<DriverTripHistory />} />
      </Route>

      <Route path="/admin" element={<RoleLayout role="admin" />}>
        <Route index element={<AdminDashboard />} />
        <Route path="monitoring" element={<AdminMonitoring />} />
        <Route path="students" element={<AdminStudents />} />
        <Route path="drivers" element={<AdminDrivers />} />
        <Route path="vehicles" element={<AdminVehicles />} />
        <Route path="routes" element={<AdminRoutes />} />
        <Route path="stops" element={<AdminStops />} />
      </Route>

      <Route path="/dashboard" element={<Navigate to="/login" replace />} />
      <Route path="*" element={<NotFound />} />
    </Routes>
  );
}
