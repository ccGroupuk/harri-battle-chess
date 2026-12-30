import { Switch, Route } from "wouter";
import { queryClient } from "./lib/queryClient";
import { QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AuthProvider, useAuth } from "@/hooks/use-auth";
import { Loader2 } from "lucide-react";

import NotFound from "@/pages/not-found";
import Home from "@/pages/Home";
import GameRoom from "@/pages/GameRoom";
import Leaderboard from "@/pages/Leaderboard";
import Shop from "@/pages/Shop";
import OnlineMatch from "@/pages/OnlineMatch";
import AuthPage from "@/pages/AuthPage";
import CustomArmyBuilder from "@/pages/CustomArmyBuilder";
import Tutorial from "@/pages/Tutorial";
import ThreePlayerGame from "@/pages/ThreePlayerGame";
import PieceStudio from "@/pages/PieceStudio";
import ArtistMarket from "@/pages/ArtistMarket";
import Friends from "@/pages/Friends";
import Challenges from "@/pages/Challenges";
import { FriendAlerts } from "@/components/FriendAlerts";
import { HolidayTheme } from "@/components/HolidayTheme";

function Router() {
  const { user, isGuest, isLoading } = useAuth();

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <Loader2 className="w-12 h-12 animate-spin text-primary" />
      </div>
    );
  }

  // Guests can play on this device; every other page needs an account.
  if (isGuest) {
    return (
      <Switch>
        <Route path="/" component={Home} />
        <Route path="/game/:id" component={GameRoom} />
        <Route path="/custom-army" component={CustomArmyBuilder} />
        <Route path="/tutorial" component={Tutorial} />
        <Route path="/three-player" component={ThreePlayerGame} />
        <Route component={AuthPage} />
      </Switch>
    );
  }

  if (!user) {
    return <AuthPage />;
  }

  return (
    <>
    <FriendAlerts />
    <Switch>
      <Route path="/" component={Home} />
      <Route path="/game/:id" component={GameRoom} />
      <Route path="/leaderboard" component={Leaderboard} />
      <Route path="/shop" component={Shop} />
      <Route path="/online" component={OnlineMatch} />
      <Route path="/custom-army" component={CustomArmyBuilder} />
      <Route path="/tutorial" component={Tutorial} />
      <Route path="/three-player" component={ThreePlayerGame} />
      <Route path="/piece-studio" component={PieceStudio} />
      <Route path="/market" component={ArtistMarket} />
      <Route path="/friends" component={Friends} />
      <Route path="/challenges" component={Challenges} />
      <Route component={NotFound} />
    </Switch>
    </>
  );
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <AuthProvider>
          <HolidayTheme />
          <Router />
          <Toaster />
        </AuthProvider>
      </TooltipProvider>
    </QueryClientProvider>
  );
}

export default App;
