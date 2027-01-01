import type { Route } from '../navigation';
import { screen } from './screen';
import { OpsScreen } from './OpsScreen';
import { MoreScreen } from './MoreScreen';

// Only the start screen is part of the first download; the others follow while you look at it (preloadScreens), so the
// game starts sooner on a phone (2026-12-29: before, every screen had to be read before anything showed).
const RouteScreen = screen(() => import('./RouteScreen').then((m) => m.RouteScreen));
const CompareScreen = screen(() => import('./CompareScreen').then((m) => m.CompareScreen));
const CareerScreen = screen(() => import('./CareerScreen').then((m) => m.CareerScreen));
const PassengerScreen = screen(() => import('./PassengerScreen').then((m) => m.PassengerScreen));
const PlaneScreen = screen(() => import('./PlaneScreen').then((m) => m.PlaneScreen));
const PlanScreen = screen(() => import('./PlanScreen').then((m) => m.PlanScreen));
const ReportScreen = screen(() => import('../report/ReportScreen').then((m) => m.ReportScreen));
const WeekReviewScreen = screen(() => import('../week/WeekReview').then((m) => m.WeekReviewScreen));
const FleetScreen = screen(() => import('./FleetScreen').then((m) => m.FleetScreen));
const NewGameScreen = screen(() => import('./NewGameScreen').then((m) => m.NewGameScreen));
const NetworkScreen = screen(() => import('./NetworkScreen').then((m) => m.NetworkScreen));
const FinanceScreen = screen(() => import('./FinanceScreen').then((m) => m.FinanceScreen));
const AirlinesScreen = screen(() => import('./AirlinesScreen').then((m) => m.AirlinesScreen));
const FlowsScreen = screen(() => import('./FlowsScreen').then((m) => m.FlowsScreen));
const MarketsScreen = screen(() => import('./MarketsScreen').then((m) => m.MarketsScreen));
const ManagementScreen = screen(() => import('./ManagementScreen').then((m) => m.ManagementScreen));
const FlightScreen = screen(() => import('./FlightScreen').then((m) => m.FlightScreen));
const FlightsScreen = screen(() => import('./FlightScreen').then((m) => m.FlightsScreen));
const SettingsScreen = screen(() => import('./SettingsScreen').then((m) => m.SettingsScreen));
const HolidaysScreen = screen(() => import('./HolidaysScreen').then((m) => m.HolidaysScreen));
const MarketingScreen = screen(() => import('./MarketingScreen').then((m) => m.MarketingScreen));
const LoyaltyScreen = screen(() => import('./LoyaltyScreen').then((m) => m.LoyaltyScreen));
const ProductScreen = screen(() => import('./ProductScreen').then((m) => m.ProductScreen));
const SharesScreen = screen(() => import('./SharesScreen').then((m) => m.SharesScreen));
const BoardScreen = screen(() => import('./BoardScreen').then((m) => m.BoardScreen));
const InvestmentsScreen = screen(() => import('./InvestmentsScreen').then((m) => m.InvestmentsScreen));
const AlliancesScreen = screen(() => import('./AlliancesScreen').then((m) => m.AlliancesScreen));
const BusinessScreen = screen(() => import('./BusinessScreen').then((m) => m.BusinessScreen));
const GroupScreen = screen(() => import('./GroupScreen').then((m) => m.GroupScreen));
const CharterScreen = screen(() => import('./CharterScreen').then((m) => m.CharterScreen));
const CargoScreen = screen(() => import('./CargoScreen').then((m) => m.CargoScreen));
const RankingsScreen = screen(() => import('./RankingsScreen').then((m) => m.RankingsScreen));
const AchievementsScreen = screen(() => import('./AchievementsScreen').then((m) => m.AchievementsScreen));
const SourcesScreen = screen(() => import('./SourcesScreen').then((m) => m.SourcesScreen));
const SavesScreen = screen(() => import('./SavesScreen').then((m) => m.SavesScreen));
const LiveryScreen = screen(() => import('./LiveryScreen').then((m) => m.LiveryScreen));
const AircraftScreen = screen(() => import('./AircraftScreen').then((m) => m.AircraftScreen));
const HistoryScreen = screen(() => import('./HistoryScreen').then((m) => m.HistoryScreen));
const AreaScreen = screen(() => import('./AreaScreen').then((m) => m.AreaScreen));
const HelpScreen = screen(() => import('./HelpScreen').then((m) => m.HelpScreen));
const MapScreen = screen(() => import('./MapScreen').then((m) => m.default));

/** Shows the screen for the current route. Both layouts use this. */
export function ScreenView({ route, isWide }: { route: Route; isWide: boolean }) {
  switch (route) {
    case 'ops':
      return <OpsScreen />;
    case 'map':
      return <MapScreen />;
    case 'network':
    case 'timetable':
    case 'fares':
    case 'hub':
    case 'rules':
      return <NetworkScreen page={route} />;
    case 'flows':
      return <FlowsScreen />;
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
    case 'passenger':
      return <PassengerScreen />;
    case 'flights':
      return <FlightsScreen />;
    case 'product':
      return <ProductScreen />;
    case 'marketing':
      return <MarketingScreen />;
    case 'holidays':
      return <HolidaysScreen />;
    case 'loyalty':
      return <LoyaltyScreen />;
    case 'shares':
      return <SharesScreen />;
    case 'compare':
      return <CompareScreen />;
    case 'career':
      return <CareerScreen />;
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
