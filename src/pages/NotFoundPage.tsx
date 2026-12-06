import { Link } from 'react-router-dom';
import { Home, Search } from 'lucide-react';
import { Button, Card } from '../components/ui';

export default function NotFoundPage() {
  return (
    <div className="max-w-lg mx-auto px-4 py-16">
      <Card className="text-center space-y-4 py-10">
        <div className="text-5xl font-extrabold text-[#0B1F3A]">404</div>
        <h1 className="text-xl font-bold text-[#0B1F3A]">Page Not Found</h1>
        <p className="text-sm text-slate-600">
          The requested E-Matdaan route does not exist. Return to the main portal or verify ballots on the Public Audit page.
        </p>
        <div className="flex justify-center gap-3 pt-2">
          <Link to="/">
            <Button variant="primary"><Home size={16} /> Back to Home</Button>
          </Link>
          <Link to="/audit">
            <Button variant="outline"><Search size={16} /> Public Audit</Button>
          </Link>
        </div>
      </Card>
    </div>
  );
}
