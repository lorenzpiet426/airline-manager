import { RouteScreen } from './RouteScreen';
import { PlaneScreen } from './PlaneScreen';
import { PlanScreen } from './PlanScreen';
import { ReportScreen } from '../report/ReportScreen';
import { WeekReviewScreen } from '../week/WeekReview';
import { Suspense, lazy } from 'react';
import type { Route } from '../navigation';
import { OpsScreen } from './OpsScreen';
import { SettingsScreen } from './SettingsScreen';
import { MoreScreen } from './MoreScreen';
import { FleetScreen } from './FleetScreen';
import { NewGameScreen } from './NewGameScreen';
import { NetworkScreen } from './NetworkScreen';
import { FinanceScreen } from './FinanceScreen';
import { AirlinesScreen } from './AirlinesScreen';
import { MarketsScreen } from './MarketsScreen';
import { ManagementScreen } from './ManagementScreen';
import { FlightScreen, FlightsScreen } from './FlightScreen';
import { LoyaltyScreen } from './LoyaltyScreen';
import { ProductScreen } from './ProductScreen';
import { SharesScreen } from './SharesScreen';
import { BoardScreen } from './BoardScreen';
import { InvestmentsScreen } from './InvestmentsScreen';
import { AlliancesScreen } from './AlliancesScreen';
import { BusinessScreen } from './BusinessScreen';
import { GroupScreen } from './GroupScreen';
import { CharterScreen } from './CharterScreen';
import { CargoScreen } from './CargoScreen';
import { RankingsScreen } from './RankingsScreen';
import { AchievementsScreen } from './AchievementsScreen';
import { SourcesScreen } from './SourcesScreen';
import { SavesScreen } from './SavesScreen';
import { LiveryScreen } from './LiveryScreen';
import { AircraftScreen } from './AircraftScreen';
import { HistoryScreen } from './HistoryScreen';
import { AreaScreen } from './AreaScreen';
import { HelpScreen } from './HelpScreen';

// The map code is big (MapLibre), so it is only downloaded when the map is first opened.
const MapScreen = lazy(() => import('./MapScreen'));

/** Shows the screen for the current route. Both layouts use this. */
export function ScreenView({ route, isWide }: { route: Route; isWide: boolean }) {
  switch (route) {
    case 'ops':
      return <OpsScreen />;
    case 'map':
      return (
        <Suspense fallback={<div className="screen" />}>
          <MapScreen />
        </Suspense>
      );
    case 'network':
    case 'timetable':
    case 'fares':
    case 'hub':
    case 'rules':
      return <NetworkScreen page={route} />;
    case 'markets':
      return <MarketsScreen />;
    case 'fleet':
    case 'acquire':
    case 'maintenance':
    case 'crews':
      return <FleetScreen page={route} />;
    case 'new':
      return <NewGameScreen />;
    case 'finance':
      return <FinanceScreen />;
    case 'airlines':
      return <AirlinesScreen />;
    case 'management':
      return <ManagementScreen />;
    case 'route':
      return <RouteScreen />;
    case 'plane':
      return <PlaneScreen />;
    case 'flight':
      return <FlightScreen />;
    case 'flights':
      return <FlightsScreen />;
    case 'product':
      return <ProductScreen />;
    case 'loyalty':
      return <LoyaltyScreen />;
    case 'shares':
      return <SharesScreen />;
    case 'board':
      return <BoardScreen />;
    case 'investments':
      return <InvestmentsScreen />;
    case 'alliances':
      return <AlliancesScreen />;
    case 'business':
      return <BusinessScreen />;
    case 'group':
      return <GroupScreen />;
    case 'charter':
      return <CharterScreen />;
    case 'cargo':
      return <CargoScreen />;
    case 'rankings':
      return <RankingsScreen />;
    case 'achievements':
      return <AchievementsScreen />;
    case 'plan':
      return <PlanScreen />;
    case 'report':
      return <ReportScreen />;
    case 'week':
      return <WeekReviewScreen />;
    case 'saves':
      return <SavesScreen />;
    case 'livery':
      return <LiveryScreen />;
    case 'aircraft':
      return <AircraftScreen />;
    case 'history':
      return <HistoryScreen />;
    case 'sources':
      return <SourcesScreen />;
    case 'settings':
      return <SettingsScreen />;
    case 'help':
      return <HelpScreen />;
    case 'area':
      return <AreaScreen />;
    case 'more':
      // "More" only exists on phones; on a computer everything is in the sidebar.
      return isWide ? <OpsScreen /> : <MoreScreen />;
  }
}
