import { Link } from 'react-router-dom';
import { ShieldAlert } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { getRoleHomePath } from '@/utils/roles';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

export function UnauthorizedPage() {
  const { user } = useAuth();
  const target = user ? getRoleHomePath(user.role) : '/login';

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4">
      <Card className="w-full max-w-md text-center">
        <CardHeader>
          <div className="mx-auto mb-2 flex h-12 w-12 items-center justify-center rounded-full bg-rose-50 text-rose-600">
            <ShieldAlert className="h-6 w-6" />
          </div>
          <CardTitle>403 — Access Denied</CardTitle>
          <CardDescription>
            Your current role does not have permission to view this workspace.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Link to={target}>
            <Button className="w-full">Return to Permitted Dashboard</Button>
          </Link>
        </CardContent>
      </Card>
    </div>
  );
}
